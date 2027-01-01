import { and, desc, eq, isNull, lt, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { computeInvoiceTotals } from "@zatca/shared";
import { ZATCA_SANDBOX_OTP, createZatcaClient } from "@zatca/shared/zatca-phase2";
import { db } from "#/db";
import { businesses, egsUnits, entitlements, invoices, lineItems, zatcaCredentials } from "#/db/schema";
import { keyRingFromProcessEnv } from "#/lib/zatca/credential-crypto";
import { mayConnect, resolveZatcaEnv, toEgsRecords, toRenewalRecords } from "#/lib/zatca/egs-records";
import { buildZatcaStatus } from "#/lib/zatca/status";
import { OnboardingError, onboardEgs, renewEgs } from "#/lib/zatca/onboarding";
import type { OnboardingEnv } from "#/lib/zatca/onboarding";
import { documentNumber } from "#/lib/zatca/document-kind";
import { activeUnit, issueStored } from "#/lib/zatca/issue-stored";
import { unitProblem } from "#/lib/zatca/unit-problem";
import { resubmitInvoice } from "#/lib/zatca/resubmit";
import { loadSigningCredential, submissionCount, zatcaUsage } from "#/lib/zatca/egs-store";
import { failureLevel, onboardingRules } from "#/lib/zatca/report";
import { reportZatcaFailure } from "#/lib/observability/server";
import { r2XmlStore } from "#/lib/zatca/xml-store";
import { createTRPCRouter, protectedProcedure } from "../init";
import { requirePriceDecimals } from "../errors";
import { isUniqueViolation, nextInvoiceSeq } from "../invoice-seq";

const onboardInput = z.object({
  otp: z.string().max(12).optional(),
  industry: z.string().min(1).max(100),
  branchName: z.string().max(100).optional(),
});

async function loadBusiness(userId: string) {
  const [row] = await db.select().from(businesses).where(eq(businesses.ownerId, userId)).limit(1);
  return row;
}

function requireEnabled(): OnboardingEnv {
  const env = resolveZatcaEnv(process.env);
  if (!env) throw new TRPCError({ code: "FORBIDDEN", message: "ZATCA_DISABLED" });
  return env;
}

async function loadOwnedInvoice(userId: string, invoiceId: string) {
  const [invoice] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.ownerId, userId)))
    .limit(1);
  if (!invoice) throw new TRPCError({ code: "NOT_FOUND", message: "INVOICE_NOT_FOUND" });
  return invoice;
}

/** Invoices ZATCA has accepted (or will, once reachable) can be corrected by a note. */
const NOTEABLE = new Set(["signed", "pending_clearance", "reported", "reported_with_warnings", "cleared", "cleared_with_warnings"]);

const noteInput = z.object({
  invoiceId: z.string(),
  kind: z.enum(["credit-note", "debit-note"]),
  reason: z.string().trim().min(1).max(500),
  lines: z
    .array(z.object({ description: z.string().min(1).max(500), qty: z.string().max(20), unitPrice: z.string().max(20) }))
    .min(1)
    .max(200)
    .optional(),
});

const RETRYABLE = new Set(["signed", "pending_clearance"]);

/** Runs onboarding or renewal, turning its errors into client codes. Never logs the OTP or secrets. */
async function callOnboarding<T>(step: "connect" | "renew", businessId: string, env: OnboardingEnv, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof OnboardingError)) {
      reportZatcaFailure({ step, code: "UNEXPECTED", env, error: e });
      throw e;
    }
    reportZatcaFailure({ step, code: e.code, env, level: failureLevel(e.code) ?? "warning", ...onboardingRules(e) });
    console.warn("[zatca] onboarding failed", { code: e.code, details: e.details, businessId, env });
    const code: TRPCError["code"] =
      e.code === "ZATCA_UNAVAILABLE" ? "SERVICE_UNAVAILABLE" : e.code === "SELLER_NOT_READY" ? "PRECONDITION_FAILED" : "BAD_REQUEST";
    throw new TRPCError({ code, message: e.code });
  }
}

export const zatcaRouter = createTRPCRouter({
  /** What the business page needs to show the onboarding card. */
  status: protectedProcedure.query(async ({ ctx }) => {
    const env = resolveZatcaEnv(process.env);
    // One round trip: business, plan and active EGS unit in a single batch.
    const businessQuery = db.select().from(businesses).where(eq(businesses.ownerId, ctx.userId)).limit(1);
    const entitlementQuery = db.select().from(entitlements).where(eq(entitlements.ownerId, ctx.userId)).limit(1);
    const unitQuery = db
      .select({
        id: egsUnits.id,
        status: egsUnits.status,
        commonName: egsUnits.commonName,
        egsSerial: egsUnits.egsSerial,
        certNotAfter: egsUnits.certNotAfter,
        vatNumber: egsUnits.vatNumber,
        credentialRejectedAt: egsUnits.credentialRejectedAt,
        autoSend: egsUnits.autoSend,
        createdAt: egsUnits.createdAt,
      })
      .from(egsUnits)
      .innerJoin(businesses, eq(businesses.id, egsUnits.businessId))
      .where(and(eq(businesses.ownerId, ctx.userId), eq(egsUnits.env, env ?? "sandbox"), eq(egsUnits.status, "active")))
      .orderBy(desc(egsUnits.createdAt))
      .limit(1);
    const [[business], [entitlement], [unit]] = env
      ? await db.batch([businessQuery, entitlementQuery, unitQuery])
      : [...(await db.batch([businessQuery, entitlementQuery])), []];
    const used = env && unit ? await zatcaUsage(ctx.userId, env) : 0;
    return buildZatcaStatus({ env, business, entitlement, unit, used });
  }),

  onboard: protectedProcedure.input(onboardInput).mutation(async ({ ctx, input }) => {
    const env = requireEnabled();
    const business = await loadBusiness(ctx.userId);
    if (!business) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "BUSINESS_REQUIRED" });

    const [existing] = await db
      .select()
      .from(egsUnits)
      .where(and(eq(egsUnits.businessId, business.id), eq(egsUnits.env, env), eq(egsUnits.status, "active")))
      .limit(1);
    // A business that changed its VAT number is another taxpayer to ZATCA: it needs a new device.
    const replaces = existing && unitProblem(existing, business.vatNumber, new Date()) === "VAT_NUMBER_CHANGED" ? existing : null;
    if (existing && !replaces) throw new TRPCError({ code: "CONFLICT", message: "EGS_ALREADY_ACTIVE" });

    if (!mayConnect(env, business.vatNumber, process.env)) throw new TRPCError({ code: "FORBIDDEN", message: "ZATCA_NOT_OPEN" });

    // Fail before calling ZATCA if the KEK secrets are missing.
    const ring = keyRingFromProcessEnv();
    const result = await callOnboarding("connect", business.id, env, () =>
      onboardEgs({
        seller: { ...business, businessId: business.id },
        env,
        otp: env === "sandbox" ? ZATCA_SANDBOX_OTP : (input.otp ?? ""),
        industry: input.industry,
        branchName: input.branchName,
        client: createZatcaClient({ environment: env }),
      }),
    );

    const records = await toEgsRecords({ businessId: business.id, result, ring });
    try {
      await db.batch([
        db.update(egsUnits).set({ status: "revoked", updatedAt: new Date() }).where(eq(egsUnits.id, replaces?.id ?? "")),
        db.insert(egsUnits).values(records.unit),
        db.insert(zatcaCredentials).values(records.credentials),
      ]);
    } catch (e) {
      // Connected twice at the same moment: the first one stays.
      if (isUniqueViolation(e)) throw new TRPCError({ code: "CONFLICT", message: "EGS_ALREADY_ACTIVE" });
      throw e;
    }
    return { id: records.unit.id, env, commonName: records.unit.commonName, certNotAfter: records.unit.certNotAfter };
  }),

  /** New certificate for the connected device, with a new OTP. The invoice chain continues. */
  renew: protectedProcedure.input(z.object({ otp: z.string().max(12).optional() })).mutation(async ({ ctx, input }) => {
    const env = requireEnabled();
    const business = await loadBusiness(ctx.userId);
    if (!business) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "BUSINESS_REQUIRED" });
    const unit = await activeUnit(business.id, env);
    if (unitProblem(unit, business.vatNumber, new Date()) === "VAT_NUMBER_CHANGED") {
      throw new TRPCError({ code: "CONFLICT", message: "RENEWAL_NOT_POSSIBLE" });
    }
    const ring = keyRingFromProcessEnv();
    const current = await loadSigningCredential(unit.id, unit.activeCredentialId);
    const result = await callOnboarding("renew", business.id, env, () =>
      renewEgs({
        seller: { ...business, businessId: business.id },
        env,
        otp: env === "sandbox" ? ZATCA_SANDBOX_OTP : (input.otp ?? ""),
        client: createZatcaClient({ environment: env }),
        unit,
        current,
      }),
    );
    const records = await toRenewalRecords({ unitId: unit.id, result, ring });
    const now = new Date();
    await db.batch([
      db.update(zatcaCredentials).set({ revokedAt: now }).where(and(eq(zatcaCredentials.egsUnitId, unit.id), isNull(zatcaCredentials.revokedAt))),
      db.insert(zatcaCredentials).values(records.credentials),
      db.update(egsUnits).set({ ...records.unit, updatedAt: now }).where(eq(egsUnits.id, unit.id)),
    ]);
    return { certNotAfter: records.unit.certNotAfter };
  }),

  /** Send new invoices as soon as they are saved, or only when the user presses Send. */
  setAutoSend: protectedProcedure.input(z.object({ on: z.boolean() })).mutation(async ({ ctx, input }) => {
    const env = requireEnabled();
    const business = await loadBusiness(ctx.userId);
    if (!business) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "BUSINESS_REQUIRED" });
    const unit = await activeUnit(business.id, env);
    await db.update(egsUnits).set({ autoSend: input.on, updatedAt: new Date() }).where(eq(egsUnits.id, unit.id));
    return { autoSend: input.on };
  }),

  /** The signed XML; for a cleared invoice, the copy ZATCA stamped. Business customers are entitled to it. */
  xml: protectedProcedure.input(z.object({ invoiceId: z.string() })).mutation(async ({ ctx, input }) => {
    const invoice = await loadOwnedInvoice(ctx.userId, input.invoiceId);
    const cleared = invoice.zatcaStatus === "cleared" || invoice.zatcaStatus === "cleared_with_warnings";
    // Never hand out our own copy of a cleared invoice as if ZATCA had stamped it.
    if (cleared && !invoice.clearedXmlKey && !invoice.clearedXmlPending) {
      reportZatcaFailure({ step: "stamped_copy", code: "CLEARED_XML_MISSING", env: resolveZatcaEnv(process.env) });
      throw new TRPCError({ code: "NOT_FOUND", message: "CLEARED_XML_MISSING" });
    }
    const key = invoice.clearedXmlKey ?? invoice.signedXmlKey;
    const xml = invoice.clearedXmlPending ?? (key ? await (await r2XmlStore()).get(key) : null);
    if (key && !xml) reportZatcaFailure({ step: "stamped_copy", code: "STORED_XML_LOST", env: resolveZatcaEnv(process.env) });
    if (!xml) throw new TRPCError({ code: "NOT_FOUND", message: "INVOICE_NOT_FOUND" });
    return { xml, fileName: `${documentNumber(invoice.seqNumber, invoice.zatcaKind)}.xml` };
  }),

  /**
   * Sign the invoice at the next ICV of the business's EGS, store it, then clear
   * or report it. For an invoice ZATCA refused: a new document from today's data.
   */
  issueInvoice: protectedProcedure.input(z.object({ invoiceId: z.string() })).mutation(async ({ ctx, input }) => {
    const env = requireEnabled();
    const invoice = await loadOwnedInvoice(ctx.userId, input.invoiceId);
    return issueStored(ctx.userId, invoice, env);
  }),

  /**
   * Credit or debit note against a signed invoice, signed and sent straight away.
   * Without lines, a credit note credits the whole invoice.
   */
  createNote: protectedProcedure.input(noteInput).mutation(async ({ ctx, input }) => {
    const env = requireEnabled();
    if (input.lines) requirePriceDecimals(input.lines);
    const original = await loadOwnedInvoice(ctx.userId, input.invoiceId);
    const unit = await activeUnit(original.businessId, env);
    const [originalUnit] = original.egsUnitId
      ? await db.select({ env: egsUnits.env }).from(egsUnits).where(eq(egsUnits.id, original.egsUnitId)).limit(1)
      : [];
    if ((original.zatcaKind ?? "invoice") !== "invoice" || !NOTEABLE.has(original.zatcaStatus) || originalUnit?.env !== env) {
      throw new TRPCError({ code: "CONFLICT", message: "INVOICE_NOT_NOTEABLE" });
    }
    const [seller] = await db.select({ vatNumber: businesses.vatNumber }).from(businesses).where(eq(businesses.id, original.businessId)).limit(1);
    const problem = unitProblem(unit, seller?.vatNumber ?? null, new Date());
    if (problem) throw new TRPCError({ code: "PRECONDITION_FAILED", message: problem });
    let lines = input.lines;
    if (!lines) {
      if (input.kind === "debit-note") throw new TRPCError({ code: "BAD_REQUEST", message: "INVALID_INVOICE_DRAFT" });
      const items = await db.select().from(lineItems).where(eq(lineItems.invoiceId, original.id)).orderBy(lineItems.sortOrder);
      lines = items.map((i) => ({ description: i.description, qty: i.qty, unitPrice: i.unitPrice }));
    }
    const computed = computeInvoiceTotals(lines.map((l, i) => ({ ...l, sortOrder: i })));
    if (Number(computed.total) <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "INVALID_INVOICE_TOTALS" });

    /** Credit already given on this invoice, counting only notes numbered before `beforeSeq`. */
    const credited = async (beforeSeq?: number) => {
      const [row] = await db
        .select({ credited: sql<string>`coalesce(sum(${invoices.total}), 0)::text` })
        .from(invoices)
        .leftJoin(egsUnits, eq(egsUnits.id, invoices.egsUnitId))
        .where(
          and(
            eq(invoices.billingReferenceInvoiceId, original.id),
            eq(invoices.zatcaKind, "credit-note"),
            // Not notes sent as a test. One without a device is being signed right now.
            or(isNull(invoices.egsUnitId), eq(egsUnits.env, env)),
            ne(invoices.zatcaStatus, "rejected"),
            ...(beforeSeq === undefined ? [] : [lt(invoices.seqNumber, beforeSeq)]),
          ),
        );
      return Number(row?.credited ?? 0);
    };
    const exceeds = (already: number) =>
      input.kind === "credit-note" && already + Number(computed.total) > Number(original.total) + 0.001;
    if (exceeds(await credited())) throw new TRPCError({ code: "BAD_REQUEST", message: "CREDIT_EXCEEDS_INVOICE" });

    let note: typeof invoices.$inferSelect | undefined;
    for (let attempt = 0; attempt < 3 && !note; attempt++) {
      const seqNumber = await nextInvoiceSeq(original.businessId);
      const id = crypto.randomUUID();
      try {
        [note] = await db
          .insert(invoices)
          .values({
            id,
            ownerId: ctx.userId,
            businessId: original.businessId,
            clientId: original.clientId,
            seqNumber,
            issueDate: new Date(),
            // Notes carry no payment status of their own.
            status: "draft",
            subtotal: computed.subtotal,
            vatAmount: computed.vatAmount,
            total: computed.total,
            currency: original.currency,
            zatcaKind: input.kind,
            zatcaStatus: "draft",
            billingReferenceInvoiceId: original.id,
            adjustmentReason: input.reason.trim(),
          })
          .returning();
      } catch (e) {
        if (isUniqueViolation(e) && attempt < 2) continue;
        throw e;
      }
      await db.insert(lineItems).values(
        computed.lineItems.map((item) => ({
          id: crypto.randomUUID(),
          invoiceId: id,
          description: item.description,
          qty: item.qty,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
          sortOrder: item.sortOrder,
        })),
      );
    }
    if (!note) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "INVOICE_CREATE_FAILED" });
    const noteId = note.id;
    // Lines are deleted with it. Nothing was signed, so the note never existed.
    const discard = () => db.delete(invoices).where(and(eq(invoices.id, noteId), isNull(invoices.icv)));
    // Two notes saved at the same moment: the later number gives way.
    if (exceeds(await credited(note.seqNumber))) {
      await discard();
      throw new TRPCError({ code: "BAD_REQUEST", message: "CREDIT_EXCEEDS_INVOICE" });
    }
    try {
      return { noteId, ...(await issueStored(ctx.userId, note, env)) };
    } catch (e) {
      await discard();
      throw e;
    }
  }),

  /** Re-send an already-signed invoice that ZATCA could not be reached for. Never re-signs. */
  retrySubmission: protectedProcedure.input(z.object({ invoiceId: z.string() })).mutation(async ({ ctx, input }) => {
    const env = requireEnabled();
    const invoice = await loadOwnedInvoice(ctx.userId, input.invoiceId);
    const { egsUnitId, signedXmlKey, invoiceHash, zatcaUuid, zatcaSubtype } = invoice;
    if (!RETRYABLE.has(invoice.zatcaStatus) || !egsUnitId || !signedXmlKey || !invoiceHash || !zatcaUuid || !zatcaSubtype) {
      throw new TRPCError({ code: "CONFLICT", message: "INVOICE_NOT_RETRYABLE" });
    }
    // The device that signed it, which may since have been replaced.
    const [unit] = await db.select().from(egsUnits).where(eq(egsUnits.id, egsUnitId)).limit(1);
    if (!unit?.activeCredentialId || unit.env !== env) throw new TRPCError({ code: "CONFLICT", message: "INVOICE_NOT_RETRYABLE" });
    const status = await resubmitInvoice({
      ref: { invoiceId: invoice.id, egsUnitId, activeCredentialId: unit.activeCredentialId, signedXmlKey, invoiceHash, zatcaUuid, zatcaSubtype, zatcaKind: invoice.zatcaKind },
      env,
      store: await r2XmlStore(),
      attempt: (await submissionCount(invoice.id)) + 1,
    });
    return { status };
  }),
});
