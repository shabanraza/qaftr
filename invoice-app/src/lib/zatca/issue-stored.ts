/**
 * Signs a stored invoice or note and sends it to ZATCA: the one path used by
 * the Send button, "correct and send again", notes and the hourly job.
 * Server-only. Throws TRPCError with a client error code.
 */
import { TRPCError } from '@trpc/server'
import { and, desc, eq } from 'drizzle-orm'
import { createZatcaClient } from '@zatca/shared/zatca-phase2'
import { db } from '#/db'
import { businesses, clients, egsUnits, entitlements, invoices, lineItems } from '#/db/schema'
import { limitFor } from './allowance'
import { documentNumber, isUnsent } from './document-kind'
import { claimChain, loadSigningCredential, readChain, submissionCount, unqueue, withinCredit, zatcaUsage } from './egs-store'
import { savedInvoiceType } from '#/lib/workspace/document-display'
import { toZatcaDocument } from './invoice-mapping'
import { IssueError, issueInvoice } from './issue'
import type { ZatcaIssueStatus } from './issue'
import type { OnboardingEnv } from './onboarding'
import { failureLevel, reportKind, reportOnce, saveAndReport } from './report'
import { riyadhDateTime } from './riyadh-time'
import { unitProblem } from './unit-problem'
import { r2XmlStore } from './xml-store'
import { reportZatcaFailure } from '#/lib/observability/server'

export type InvoiceRow = typeof invoices.$inferSelect

export async function activeUnit(businessId: string, env: OnboardingEnv) {
  const [unit] = await db
    .select()
    .from(egsUnits)
    .where(and(eq(egsUnits.businessId, businessId), eq(egsUnits.env, env), eq(egsUnits.status, 'active')))
    .orderBy(desc(egsUnits.createdAt))
    .limit(1)
  if (!unit?.activeCredentialId) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'EGS_NOT_ONBOARDED' })
  return { ...unit, activeCredentialId: unit.activeCredentialId }
}

const refuse = (message: string) => new TRPCError({ code: 'PRECONDITION_FAILED', message })

/** Codes that only the user can resolve; anything else is worth another try. */
const TEMPORARY = new Set(['CHAIN_BUSY', 'CERT_EXPIRED', 'RECONNECT_REQUIRED', 'ISSUE_DATE_IN_FUTURE'])

/** What is known of the document when something fails. */
interface About {
  subtype?: 'standard' | 'simplified'
}

export async function issueStored(ownerId: string, invoice: InvoiceRow, env: OnboardingEnv) {
  const about: About = {}
  try {
    return await issue(ownerId, invoice, env, about)
  } catch (e) {
    const code = e instanceof TRPCError ? e.message : 'UNEXPECTED'
    const level = failureLevel(code)
    if (level) {
      const failure = { step: 'sign', code, env, level, kind: reportKind(invoice.zatcaKind, about.subtype), ...(e instanceof TRPCError ? {} : { error: e }) } as const
      // The hourly job meets a queued invoice again and again.
      if (invoice.zatcaStatus === 'queued') await reportOnce(invoice.id, failure)
      else reportZatcaFailure(failure)
    }
    if (e instanceof TRPCError && e.code === 'PRECONDITION_FAILED' && invoice.zatcaStatus === 'queued' && !TEMPORARY.has(e.message)) {
      await unqueue(invoice.id, e.message)
    }
    throw e
  }
}

async function issue(ownerId: string, invoice: InvoiceRow, env: OnboardingEnv, about: About): Promise<{ status: ZatcaIssueStatus; icv: number; subtype: string }> {
  const [[business], [entitlement], items, [client], [original], [previousUnit]] = await Promise.all([
    db.select().from(businesses).where(and(eq(businesses.id, invoice.businessId), eq(businesses.ownerId, ownerId))).limit(1),
    db.select().from(entitlements).where(eq(entitlements.ownerId, ownerId)).limit(1),
    db.select().from(lineItems).where(eq(lineItems.invoiceId, invoice.id)).orderBy(lineItems.sortOrder),
    invoice.clientId
      ? db.select().from(clients).where(and(eq(clients.id, invoice.clientId), eq(clients.ownerId, ownerId))).limit(1)
      : Promise.resolve([]),
    invoice.billingReferenceInvoiceId
      ? db.select().from(invoices).where(and(eq(invoices.id, invoice.billingReferenceInvoiceId), eq(invoices.ownerId, ownerId))).limit(1)
      : Promise.resolve([]),
    invoice.egsUnitId ? db.select({ env: egsUnits.env }).from(egsUnits).where(eq(egsUnits.id, invoice.egsUnitId)).limit(1) : Promise.resolve([]),
  ])
  if (!business) throw new TRPCError({ code: 'NOT_FOUND', message: 'BUSINESS_NOT_FOUND' })
  about.subtype = original?.zatcaSubtype ?? savedInvoiceType({ zatcaSubtype: null, client })

  // Sent to a test environment only: for ZATCA proper it was never issued.
  const testOnly = previousUnit !== undefined && previousUnit.env !== env
  const refused = invoice.zatcaStatus === 'rejected' && !testOnly
  if (!isUnsent(invoice.zatcaStatus) && !refused && !testOnly) throw new TRPCError({ code: 'CONFLICT', message: 'INVOICE_ALREADY_SIGNED' })

  const now = new Date()
  if (isUnsent(invoice.zatcaStatus) && riyadhDateTime(invoice.issueDate).date > riyadhDateTime(now).date) throw refuse('ISSUE_DATE_IN_FUTURE')
  const kind = invoice.zatcaKind ?? 'invoice'
  if (kind !== 'invoice' && (!original?.zatcaSubtype || !invoice.adjustmentReason)) {
    throw new TRPCError({ code: 'CONFLICT', message: 'INVOICE_NOT_NOTEABLE' })
  }
  // A test invoice may be sent for real later; a note may not. It corrects what ZATCA
  // holds, and ZATCA proper never had the invoice this one was written for.
  if (kind !== 'invoice' && original) {
    const [originalUnit] = original.egsUnitId
      ? await db.select({ env: egsUnits.env }).from(egsUnits).where(eq(egsUnits.id, original.egsUnitId)).limit(1)
      : []
    if (testOnly || originalUnit?.env !== env) throw new TRPCError({ code: 'CONFLICT', message: 'INVOICE_NOT_NOTEABLE' })
  }
  const unit = await activeUnit(business.id, env)
  const problem = unitProblem(unit, business.vatNumber, now)
  if (problem) throw refuse(problem)

  const credit =
    kind === 'credit-note' && original ? { originalId: original.id, originalTotal: original.total, noteTotal: invoice.total, env } : null
  const limit = limitFor({ entitlement, kind, zatcaStatus: refused ? 'rejected' : 'draft' })
  const credential = await loadSigningCredential(unit.id, unit.activeCredentialId)
  const store = await r2XmlStore()
  const firstAttempt = (await submissionCount(invoice.id)) + 1
  let documentUuid = ''

  try {
    const { status, claim } = await issueInvoice({
      credential,
      requireOwnCertificate: env !== 'sandbox',
      keyPrefix: `zatca/${business.id}/${unit.id}`,
      reportDueAt: refused ? invoice.reportDueAt : null,
      attempt: firstAttempt,
      build: (chain, uuid, at) =>
        toZatcaDocument({
          env,
          invoice,
          items,
          business,
          client: client ?? null,
          chain,
          uuid,
          now: at,
          ...(refused && invoice.issueDateKsa && invoice.issueTimeKsa
            ? { firstIssued: { date: invoice.issueDateKsa, time: invoice.issueTimeKsa } }
            : {}),
          ...(kind !== 'invoice' && original?.zatcaSubtype
            ? {
                note: {
                  kind,
                  originalNumber: documentNumber(original.seqNumber, original.zatcaKind),
                  originalSubtype: original.zatcaSubtype,
                  reason: invoice.adjustmentReason ?? '',
                },
              }
            : {}),
        }),
      deps: {
        readChain: async () => {
          if (limit !== null && (await zatcaUsage(ownerId, env, invoice.id)) >= limit) throw new IssueError('ZATCA_FREE_LIMIT')
          if (credit && !(await withinCredit(credit, invoice.id))) throw new IssueError('CREDIT_EXCEEDS_INVOICE')
          return readChain(unit.id)
        },
        claim: (c) => {
          documentUuid = c.uuid
          return claimChain(
            {
              egsUnitId: unit.id,
              credentialId: unit.activeCredentialId,
              invoiceId: invoice.id,
              ownerId,
              env,
              replacesUuid: invoice.zatcaUuid,
              fromStatus: invoice.zatcaStatus,
              credit,
              limit,
            },
            c,
          )
        },
        putXml: (k, x) => store.put(k, x),
        client: createZatcaClient({ environment: env }),
        saveOutcome: (o) =>
          saveAndReport({ invoiceId: invoice.id, egsUnitId: unit.id, uuid: documentUuid, env, kind: reportKind(kind, about.subtype) }, o),
      },
    })
    return { status, icv: claim.icv, subtype: claim.subtype }
  } catch (e) {
    if (e instanceof IssueError) {
      console.warn('[zatca] issue failed', { code: e.code, invoiceId: invoice.id })
      throw e.code === 'CHAIN_BUSY' ? new TRPCError({ code: 'CONFLICT', message: e.code }) : refuse(e.code)
    }
    throw e
  }
}
