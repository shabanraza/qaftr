import { and, eq, gte, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { db } from "#/db";
import { invoices, lineItems, businesses, clients, egsUnits, entitlements, invoiceEvents } from "#/db/schema";
import { checkSavedTotals, computeInvoiceTotals, totalsMatch } from "@zatca/shared";
import { createTRPCRouter, protectedProcedure } from "../init";
import { isUniqueViolation, nextInvoiceSeq, retireInvoiceSeq } from "../invoice-seq";
import { requirePriceDecimals, throwNotFound } from "../errors";
import { FREE_INVOICE_LIMIT, startOfCurrentMonth } from "#/lib/billing/free-plan";
import { isNote, isUnsent } from "#/lib/zatca/document-kind";
import { resolveZatcaEnv } from "#/lib/zatca/egs-records";
import { heldForClearance, viewInvoice } from "#/lib/zatca/invoice-view";
import { initialZatcaStatus } from "#/lib/zatca/queue";
import { savedInvoiceType } from "#/lib/workspace/document-display";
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

const viewUnit = { id: egsUnits.id, env: egsUnits.env, status: egsUnits.status, createdAt: egsUnits.createdAt };

export const invoicesRouter = createTRPCRouter({
  list: protectedProcedure.query(async ({ ctx }) => {
    try {
      const [rows, units, buyers] = await db.batch([
        db.select().from(invoices).where(eq(invoices.ownerId, ctx.userId)).orderBy(sql`${invoices.createdAt} desc`),
        db
          .select({ ...viewUnit, businessId: egsUnits.businessId })
          .from(egsUnits)
          .innerJoin(businesses, eq(businesses.id, egsUnits.businessId))
          .where(eq(businesses.ownerId, ctx.userId)),
        db
          .select({ id: clients.id, name: clients.name, vatNumber: clients.vatNumber, idScheme: clients.idScheme, idValue: clients.idValue })
          .from(clients)
          .where(eq(clients.ownerId, ctx.userId)),
      ]);
      const buyerById = new Map(buyers.map((c) => [c.id, c]));
      const env = resolveZatcaEnv(process.env);
      // Overdue is derived on read (no UPDATE per list call).
      const now = new Date();
      return rows.map((row) => {
        const own = units.filter((u) => u.businessId === row.businessId);
        const invoice = viewInvoice(row, own, env);
        const type = savedInvoiceType({ zatcaSubtype: invoice.zatcaSubtype, client: buyerById.get(row.clientId ?? "") ?? null });
        return { ...withEffectiveStatus(invoice, now), zatcaHold: heldForClearance(invoice, type, own, env) };
      });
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
      const [row] = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.id, input.id), eq(invoices.ownerId, ctx.userId)))
        .limit(1);
      if (!row) throwNotFound("INVOICE_NOT_FOUND");

      const env = resolveZatcaEnv(process.env);
      const units = await db.select(viewUnit).from(egsUnits).where(eq(egsUnits.businessId, row.businessId));
      const invoice = viewInvoice(row, units, env);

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

      // A sent invoice shows the parties as signed, whatever the profiles say now.
      const client = invoice.zatcaParties
        ? invoice.zatcaParties.buyer && { phone: clientRows[0]?.phone ?? null, email: clientRows[0]?.email ?? null, ...invoice.zatcaParties.buyer }
        : (clientRows[0] ?? null);
      return {
        ...withEffectiveStatus(invoice),
        lineItems: items,
        business: businessRows[0] ? { ...businessRows[0], ...invoice.zatcaParties?.seller } : null,
        client,
        /** Not for the customer yet: every download and share button checks this. */
        zatcaHold: heldForClearance(invoice, savedInvoiceType({ zatcaSubtype: invoice.zatcaSubtype, client }), units, env),
        /** For credit/debit notes: the invoice they correct. */
        original: originalRows[0] ?? null,
      };
    }),

  create: protectedProcedure.input(createInvoiceInput).mutation(async ({ ctx, input }) => {
    const { lineItems: items, subtotal, vatAmount, total, ...invoiceData } = input;
    requirePriceDecimals(items);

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
      const monthStart = startOfCurrentMonth();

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
        .select({ status: invoices.status, businessId: invoices.businessId })
        .from(invoices)
        .where(and(eq(invoices.id, input.id), eq(invoices.ownerId, ctx.userId)))
        .limit(1);

      // Taking an invoice back to draft before it is signed stops the sending. Issuing a
      // draft never sends it: it waits for the user to press Send, who then reads that it
      // cannot be undone. Decided inside the UPDATE, because signing may be under way.
      const unsent = sql`${invoices.icv} is null and coalesce(${invoices.zatcaKind}, 'invoice') = 'invoice'`;
      const issuesDraft =
        currInvoice?.status === "draft" && input.status !== "draft" && (await initialZatcaStatus(currInvoice.businessId, input.status)) !== "not_required";
      const zatcaStatus =
        input.status === "draft"
          ? sql`case when ${unsent} and ${invoices.zatcaStatus} in ('queued', 'draft') then 'not_required' else ${invoices.zatcaStatus} end`
          : issuesDraft
            ? sql`case when ${unsent} and ${invoices.zatcaStatus} = 'not_required' then 'draft' else ${invoices.zatcaStatus} end`
            : undefined;

      const [saved] = await db
        .update(invoices)
        .set({ status: input.status, ...(zatcaStatus ? { zatcaStatus: sql`(${zatcaStatus})::zatca_status` } : {}), updatedAt: new Date() })
        .where(and(eq(invoices.id, input.id), eq(invoices.ownerId, ctx.userId)))
        .returning();
      if (!saved) throwNotFound("INVOICE_NOT_FOUND");
      const { clearedXmlPending: _, ...updated } = saved;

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
      const deleted = await db
        .delete(invoices)
        // Still unsigned at this moment: sending may have started since the check above.
        .where(and(eq(invoices.id, input.id), eq(invoices.ownerId, ctx.userId), isNull(invoices.icv)))
        .returning({ id: invoices.id });
      if (row && !deleted.length) throw new TRPCError({ code: "CONFLICT", message: "INVOICE_LOCKED" });
    }),

  /**
   * Corrects VAT that older code rounded a halala away from the way ZATCA adds it
   * up, on the user's request. Never another amount, and never on a paid or signed
   * invoice.
   */
  recalculate: protectedProcedure.input(z.object({ id: z.string() })).mutation(async ({ ctx, input }) => {
    const locked = () => new TRPCError({ code: "CONFLICT", message: "INVOICE_LOCKED" });
    const [row] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, input.id), eq(invoices.ownerId, ctx.userId)))
      .limit(1);
    if (!row) throwNotFound("INVOICE_NOT_FOUND");
    if (row.status === "paid" || row.icv !== null || !isUnsent(row.zatcaStatus) || isNote(row.zatcaKind)) throw locked();
    const items = await db.select().from(lineItems).where(eq(lineItems.invoiceId, input.id)).orderBy(lineItems.sortOrder);
    const check = checkSavedTotals(row, items);
    if (check.kind === "line-totals") throw new TRPCError({ code: "CONFLICT", message: "LINE_TOTALS_MISMATCH" });
    if (check.kind === "ok") return { total: row.total };
    const [saved] = await db
      .update(invoices)
      .set({ vatAmount: check.vatAmount, total: check.total, zatcaLastError: null, updatedAt: new Date() })
      .where(
        and(
          eq(invoices.id, input.id),
          eq(invoices.ownerId, ctx.userId),
          // Paid or signed since it was read: leave it.
          ne(invoices.status, "paid"),
          isNull(invoices.icv),
          eq(invoices.total, row.total),
        ),
      )
      .returning({ total: invoices.total });
    if (!saved) throw locked();
    return saved;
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
      const [owned] = await db
        .select({ id: invoices.id })
        .from(invoices)
        .where(and(eq(invoices.id, input.invoiceId), eq(invoices.ownerId, ctx.userId)))
        .limit(1);
      if (!owned) throwNotFound("INVOICE_NOT_FOUND");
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
