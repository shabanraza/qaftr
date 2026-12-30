import { and, eq, gte, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { db } from "#/db";
import { invoices, lineItems, businesses, clients, entitlements, invoiceEvents } from "#/db/schema";
import { computeInvoiceTotals, totalsMatch } from "@zatca/shared";
import { createTRPCRouter, protectedProcedure } from "../init";
import { isUniqueViolation, nextInvoiceSeq, retireInvoiceSeq } from "../invoice-seq";
import { throwNotFound } from "../errors";
import { FREE_INVOICE_LIMIT } from "./billing";
import { isUnsent } from "#/lib/zatca/egs-store";
import { initialZatcaStatus } from "#/lib/zatca/queue";
import { withEffectiveStatus } from "#/lib/workspace/invoice-status";

const lineItemInput = z.object({
  description: z.string().min(1),
  qty: z.string(),
  unitPrice: z.string(),
  lineTotal: z.string(),
  sortOrder: z.number().default(0),
});

const createInvoiceInput = z.object({
  businessId: z.string(),
  clientId: z.string().optional(),
  issueDate: z.string(), // ISO string
  dueDate: z.string().optional(),
  /** YYYY-MM-DD; printed (and sent to ZATCA) only when it differs from the issue date. */
  supplyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  poNumber: z.string().trim().max(50).optional(),
  /** "draft" keeps it out of collections until the user marks it issued. */
  status: z.enum(["draft", "unpaid"]).default("unpaid"),
  notes: z.string().optional(),
  currency: z.string().default("SAR"),
  subtotal: z.string(),
  vatAmount: z.string(),
  total: z.string(),
  lineItems: z.array(lineItemInput).min(1),
});

const MAX_SEQ_RETRIES = 3;

export const invoicesRouter = createTRPCRouter({
  list: protectedProcedure.query(async ({ ctx }) => {
    try {
      const rows = await db
        .select()
        .from(invoices)
        .where(eq(invoices.ownerId, ctx.userId))
        .orderBy(sql`${invoices.createdAt} desc`);
      // Overdue is derived on read (no UPDATE per list call).
      const now = new Date();
      return rows.map((row) => withEffectiveStatus(row, now));
    } catch (err) {
      console.error("[invoices.list] fetch failed:", err);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "INVOICES_LOAD_FAILED",
      });
    }
  }),

  get: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const [invoice] = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.id, input.id), eq(invoices.ownerId, ctx.userId)))
        .limit(1);
      if (!invoice) throwNotFound("INVOICE_NOT_FOUND");

      const [items, businessRows, clientRows, originalRows] = await Promise.all([
        db.select().from(lineItems).where(eq(lineItems.invoiceId, invoice.id))
          .orderBy(lineItems.sortOrder),
        db
          .select()
          .from(businesses)
          .where(
            and(eq(businesses.id, invoice.businessId), eq(businesses.ownerId, ctx.userId)),
          )
          .limit(1),
        invoice.clientId
          ? db
              .select()
              .from(clients)
              .where(and(eq(clients.id, invoice.clientId), eq(clients.ownerId, ctx.userId)))
              .limit(1)
          : Promise.resolve([]),
        invoice.billingReferenceInvoiceId
          ? db
              .select({ id: invoices.id, seqNumber: invoices.seqNumber, zatcaKind: invoices.zatcaKind })
              .from(invoices)
              .where(and(eq(invoices.id, invoice.billingReferenceInvoiceId), eq(invoices.ownerId, ctx.userId)))
              .limit(1)
          : Promise.resolve([]),
      ]);

      return {
        ...withEffectiveStatus(invoice),
        lineItems: items,
        // A sent invoice shows the parties as signed, whatever the profiles say now.
        business: businessRows[0] ? { ...businessRows[0], ...invoice.zatcaParties?.seller } : null,
        client: invoice.zatcaParties
          ? invoice.zatcaParties.buyer && { phone: clientRows[0]?.phone ?? null, email: clientRows[0]?.email ?? null, ...invoice.zatcaParties.buyer }
          : (clientRows[0] ?? null),
        /** For credit/debit notes: the invoice they correct. */
        original: originalRows[0] ?? null,
      };
    }),

  create: protectedProcedure.input(createInvoiceInput).mutation(async ({ ctx, input }) => {
    const { lineItems: items, subtotal, vatAmount, total, ...invoiceData } = input;

    const [business] = await db
      .select({ id: businesses.id })
      .from(businesses)
      .where(and(eq(businesses.id, input.businessId), eq(businesses.ownerId, ctx.userId)))
      .limit(1);

    if (!business) {
      throw new TRPCError({ code: "NOT_FOUND", message: "BUSINESS_NOT_FOUND" });
    }

    if (input.clientId) {
      const [client] = await db
        .select({ id: clients.id })
        .from(clients)
        .where(and(eq(clients.id, input.clientId), eq(clients.ownerId, ctx.userId)))
        .limit(1);

      if (!client) throwNotFound("CLIENT_NOT_FOUND");
    }

    const computed = computeInvoiceTotals(items);
    if (!totalsMatch(computed, { subtotal, vatAmount, total })) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "INVALID_INVOICE_TOTALS" });
    }

    const [entitlement] = await db
      .select()
      .from(entitlements)
      .where(eq(entitlements.ownerId, ctx.userId))
      .limit(1);

    const isPro = entitlement?.plan === "pro" && entitlement.status === "active";
    if (!isPro) {
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);

      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(invoices)
        .where(
          and(eq(invoices.ownerId, ctx.userId), gte(invoices.createdAt, monthStart), sql`coalesce(${invoices.zatcaKind}, 'invoice') = 'invoice'`),
        );

      if ((countRow?.count ?? 0) >= FREE_INVOICE_LIMIT) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "FREE_INVOICE_LIMIT",
        });
      }
    }

    const { issueDate, dueDate, ...rest } = invoiceData;
    const zatcaStatus = await initialZatcaStatus(input.businessId, input.status);

    for (let attempt = 0; attempt < MAX_SEQ_RETRIES; attempt++) {
      const invoiceId = crypto.randomUUID();

      const seqNumber = await nextInvoiceSeq(input.businessId);

      try {
        const [created] = await db
          .insert(invoices)
          .values({
            id: invoiceId,
            ownerId: ctx.userId,
            seqNumber,
            issueDate: new Date(issueDate),
            dueDate: dueDate ? new Date(dueDate) : null,
            subtotal: computed.subtotal,
            vatAmount: computed.vatAmount,
            total: computed.total,
            ...rest,
            zatcaStatus,
          })
          .returning();

        try {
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
        } catch (lineErr) {
          await db.delete(invoices).where(eq(invoices.id, invoiceId));
          throw lineErr;
        }

        try {
          await db.insert(invoiceEvents).values({
            id: crypto.randomUUID(),
            invoiceId,
            ownerId: ctx.userId,
            type: "created",
            channel: "system",
            notes: "Invoice created.",
          });
        } catch (eventErr) {
          console.error("Failed to log invoice creation event:", eventErr);
        }

        return created;
      } catch (err) {
        if (isUniqueViolation(err) && attempt < MAX_SEQ_RETRIES - 1) {
          continue;
        }
        throw err;
      }
    }

    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "INVOICE_CREATE_FAILED",
    });
  }),

  updateStatus: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        status: z.enum(["draft", "unpaid", "paid", "overdue"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [currInvoice] = await db
        .select({ status: invoices.status, businessId: invoices.businessId, zatcaStatus: invoices.zatcaStatus })
        .from(invoices)
        .where(and(eq(invoices.id, input.id), eq(invoices.ownerId, ctx.userId)))
        .limit(1);

      // Issuing a draft sends it to ZATCA; taking it back to draft before it is sent stops that.
      const zatcaStatus =
        currInvoice?.zatcaStatus === "not_required" && currInvoice.status === "draft"
          ? await initialZatcaStatus(currInvoice.businessId, input.status)
          : currInvoice?.zatcaStatus === "queued" && input.status === "draft"
            ? ("not_required" as const)
            : undefined;

      const [updated] = await db
        .update(invoices)
        .set({ status: input.status, ...(zatcaStatus ? { zatcaStatus } : {}), updatedAt: new Date() })
        .where(and(eq(invoices.id, input.id), eq(invoices.ownerId, ctx.userId)))
        .returning();
      if (!updated) throwNotFound("INVOICE_NOT_FOUND");

      if (currInvoice && currInvoice.status !== input.status) {
        try {
          await db.insert(invoiceEvents).values({
            id: crypto.randomUUID(),
            invoiceId: input.id,
            ownerId: ctx.userId,
            type: "status_changed",
            channel: "system",
            notes: `Status changed from ${currInvoice.status} to ${input.status}.`,
          });
        } catch (eventErr) {
          console.error("Failed to log status change event:", eventErr);
        }
      }

      return updated;
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [row] = await db
        .select({ zatcaStatus: invoices.zatcaStatus, businessId: invoices.businessId, seqNumber: invoices.seqNumber })
        .from(invoices)
        .where(and(eq(invoices.id, input.id), eq(invoices.ownerId, ctx.userId)))
        .limit(1);
      // Signed e-invoices are part of the ZATCA chain: correct them with a credit note instead.
      if (row && !isUnsent(row.zatcaStatus)) {
        throw new TRPCError({ code: "CONFLICT", message: "INVOICE_LOCKED" });
      }
      if (row) await retireInvoiceSeq({ ...row, ownerId: ctx.userId });
      await db
        .delete(invoices)
        // Still unsigned at this moment: sending may have started since the check above.
        .where(and(eq(invoices.id, input.id), eq(invoices.ownerId, ctx.userId), isNull(invoices.icv)));
    }),

  logEvent: protectedProcedure
    .input(
      z.object({
        invoiceId: z.string(),
        type: z.string(),
        channel: z.string().optional(),
        notes: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return await db.insert(invoiceEvents).values({
        id: crypto.randomUUID(),
        invoiceId: input.invoiceId,
        ownerId: ctx.userId,
        type: input.type,
        channel: input.channel ?? null,
        notes: input.notes ?? null,
      }).returning();
    }),

  getEvents: protectedProcedure
    .input(z.object({ invoiceId: z.string() }))
    .query(async ({ ctx, input }) => {
      return await db
        .select()
        .from(invoiceEvents)
        .where(and(eq(invoiceEvents.invoiceId, input.invoiceId), eq(invoiceEvents.ownerId, ctx.userId)))
        .orderBy(invoiceEvents.createdAt);
    }),
});
