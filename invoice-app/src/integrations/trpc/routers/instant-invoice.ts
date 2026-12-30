import { and, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  computeInvoiceTotals,
  normalizeSaudiVatNumber,
  totalsMatch,
  validateInstantInvoiceDraft,
  validateSaudiVatNumber,
} from "@zatca/shared";
import { db } from "#/db";
import { businesses, clients, entitlements, invoices, lineItems } from "#/db/schema";
import { createTRPCRouter, protectedProcedure } from "../init";
import { requirePriceDecimals } from "../errors";
import { isUniqueViolation, nextInvoiceSeq } from "../invoice-seq";
import { initialZatcaStatus } from "#/lib/zatca/queue";
import { FREE_INVOICE_LIMIT, startOfCurrentMonth } from "#/lib/billing/free-plan";
import { numberForSavedInvoice } from "#/lib/instant-invoice/invoice-number";

const lineItemInput = z.object({
  description: z.string().min(1),
  qty: z.string(),
  unitPrice: z.string(),
  lineTotal: z.string(),
  sortOrder: z.number().default(0),
});

const saveDraftInput = z.object({
  sellerName: z.string().min(1),
  sellerVat: z.string().min(1),
  sellerAddress: z.string().optional(),
  clientName: z.string().min(1),
  clientVat: z.string().optional(),
  notes: z.string().optional(),
  lineItems: z.array(lineItemInput).min(1),
  subtotal: z.string(),
  vatAmount: z.string(),
  total: z.string(),
  issueDate: z.string(),
  supplyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  clientAddress: z.string().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  /** The number already printed on the downloaded PDF. */
  seqNumber: z.number().int().min(1).max(999_999).optional(),
});

export const instantInvoiceRouter = createTRPCRouter({
  /** So a signed-in visitor does not download a number their account has used. */
  nextNumber: protectedProcedure.query(async ({ ctx }) => {
    const [business] = await db
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.ownerId, ctx.userId))
      .limit(1);
    return business ? nextInvoiceSeq(business.id) : 1;
  }),

  save: protectedProcedure.input(saveDraftInput).mutation(async ({ ctx, input }) => {
    requirePriceDecimals(input.lineItems);
    const vat = normalizeSaudiVatNumber(input.sellerVat);
    if (!validateSaudiVatNumber(vat)) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "SELLER_VAT_INVALID" });
    }

    const draft = {
      sellerName: input.sellerName,
      sellerVat: vat,
      sellerAddress: input.sellerAddress ?? "",
      clientName: input.clientName,
      clientVat: input.clientVat ?? "",
      notes: input.notes ?? "",
      lineItems: input.lineItems.map((item, index) => ({
        id: String(index),
        description: item.description,
        qty: item.qty,
        unitPrice: item.unitPrice,
      })),
    };

    const validation = validateInstantInvoiceDraft(draft);
    if (!validation.ok) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "INVALID_INVOICE_DRAFT" });
    }

    const computed = computeInvoiceTotals(
      input.lineItems.map((item, index) => ({
        description: item.description,
        qty: item.qty,
        unitPrice: item.unitPrice,
        sortOrder: index,
      })),
    );

    if (!totalsMatch(computed, input)) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "INVALID_INVOICE_TOTALS" });
    }

    const [entitlement] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.ownerId, ctx.userId))
      .limit(1);

    const isPro = entitlement?.plan === "pro" && entitlement.status === "active";
    if (!isPro) {
      const monthStart = startOfCurrentMonth();

      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(invoices)
        .where(and(eq(invoices.ownerId, ctx.userId), gte(invoices.createdAt, monthStart)));

      if ((countRow?.count ?? 0) >= FREE_INVOICE_LIMIT) {
        throw new TRPCError({ code: "FORBIDDEN", message: "FREE_INVOICE_LIMIT" });
      }
    }

    const [existingBusiness] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerId, ctx.userId))
      .limit(1);

    let businessId: string;
    if (existingBusiness) {
      const [updated] = await db
        .update(businesses)
        .set({
          nameAr: input.sellerName.trim(),
          vatNumber: vat,
          address: input.sellerAddress?.trim() || null,
          updatedAt: new Date(),
        })
        .where(eq(businesses.id, existingBusiness.id))
        .returning();
      businessId = updated!.id;
    } else {
      const [created] = await db
        .insert(businesses)
        .values({
          id: crypto.randomUUID(),
          ownerId: ctx.userId,
          nameAr: input.sellerName.trim(),
          vatNumber: vat,
          address: input.sellerAddress?.trim() || null,
          defaultLanguage: "ar",
        })
        .returning();
      businessId = created!.id;
    }

    const [client] = await db
      .insert(clients)
      .values({
        id: crypto.randomUUID(),
        ownerId: ctx.userId,
        name: input.clientName.trim(),
        vatNumber: input.clientVat?.trim() || null,
        street: input.clientAddress?.trim() || null,
      })
      .returning();

    const zatcaStatus = await initialZatcaStatus(businessId, "unpaid");
    for (let attempt = 0; attempt < 3; attempt++) {
      const invoiceId = crypto.randomUUID();
      const seqNumber = numberForSavedInvoice(await nextInvoiceSeq(businessId), input.seqNumber);

      try {
        const [created] = await db
          .insert(invoices)
          .values({
            id: invoiceId,
            ownerId: ctx.userId,
            businessId,
            clientId: client!.id,
            seqNumber,
            issueDate: new Date(input.issueDate),
            supplyDate: input.supplyDate ?? null,
            dueDate: input.dueDate ? new Date(input.dueDate) : null,
            status: "unpaid",
            notes: input.notes?.trim() || null,
            currency: "SAR",
            subtotal: computed.subtotal,
            vatAmount: computed.vatAmount,
            total: computed.total,
            zatcaStatus,
          })
          .returning();

        await db.insert(lineItems).values(
          computed.lineItems.map((item) => ({
            id: crypto.randomUUID(),
            invoiceId,
            description: item.description,
            qty: item.qty,
            unitPrice: item.unitPrice,
            lineTotal: item.lineTotal,
            sortOrder: item.sortOrder,
          })),
        );

        return created!;
      } catch (err) {
        if (isUniqueViolation(err) && attempt < 2) continue;
        throw err;
      }
    }

    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "INVOICE_CREATE_FAILED" });
  }),
});
