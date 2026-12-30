/**
 * Which ZATCA failures are worth an error report, and as what. The details of a
 * failure (messages, XML, invoice data) stay out: only codes are reported, see
 * reportZatcaFailure in lib/observability/server.ts.
 */
import { reportZatcaFailure } from '#/lib/observability/server'
import type { ZatcaFailureReport } from '#/lib/observability/server'
import type { DocumentKind } from './document-kind'
import { failedTries, noteFailure, saveOutcome } from './egs-store'
import type { IssueOutcome } from './issue'
import type { OnboardingEnv, OnboardingError } from './onboarding'

type Failure = Pick<ZatcaFailureReport, 'step' | 'code' | 'rules'>

/** What the user can put right alone, and what passes by itself. */
const WARNINGS = new Set([
  'OTP_INVALID', 'OTP_REJECTED', 'INDUSTRY_REQUIRED', 'SELLER_NOT_READY', 'BUYER_NOT_READY',
  'INVOICE_TOTALS_MISMATCH', 'LINE_TOTALS_MISMATCH', 'CREDIT_EXCEEDS_INVOICE', 'CERT_EXPIRED', 'VAT_NUMBER_CHANGED', 'CHAIN_BUSY',
])
/** Not failures: a plan limit, a date to wait for, or something already reported or done. */
const SILENT = new Set([
  'ZATCA_FREE_LIMIT', 'ISSUE_DATE_IN_FUTURE', 'RECONNECT_REQUIRED', 'INVOICE_ALREADY_SIGNED', 'INVOICE_NOT_NOTEABLE', 'EGS_NOT_ONBOARDED', 'BUSINESS_NOT_FOUND',
])

/** Null = do not report. */
export function failureLevel(code: string): 'error' | 'warning' | null {
  return SILENT.has(code) ? null : WARNINGS.has(code) ? 'warning' : 'error'
}

/** Failed tries of one document before ZATCA counts as unavailable: about two hours. */
const TRIES = 3

export function outcomeFailure(
  o: Pick<IssueOutcome, 'status' | 'endpoint' | 'httpStatus' | 'credentialRejected' | 'lastError' | 'clearedXmlKey' | 'clearedXmlPending'>,
  p: { failedTries: number; newlyRefusedCertificate: boolean },
): Failure | null {
  if (o.credentialRejected) return p.newlyRefusedCertificate ? { step: 'send', code: 'CERTIFICATE_REFUSED' } : null
  if (o.status === 'rejected') return { step: 'send', code: 'INVOICE_REFUSED', rules: o.lastError?.codes ?? [] }
  if (o.status === 'signed' || o.status === 'pending_clearance') {
    // Exactly the third, so the hourly retries after it stay quiet.
    if (p.failedTries !== TRIES) return null
    const refusedCall = o.httpStatus >= 400 && o.httpStatus < 500 && o.httpStatus !== 429
    return { step: 'send', code: refusedCall ? 'CALL_REFUSED' : 'ZATCA_UNAVAILABLE' }
  }
  if (o.endpoint !== 'clearance' || o.clearedXmlKey) return null
  return { step: 'stamped_copy', code: o.clearedXmlPending ? 'STAMPED_XML_NOT_STORED' : 'STAMPED_XML_MISSING' }
}

/** "standard-invoice", or "credit-note" while the type is not known. */
export function reportKind(kind: DocumentKind | null, subtype?: 'standard' | 'simplified' | null): string {
  return `${subtype ? `${subtype}-` : ''}${kind ?? 'invoice'}`
}

/** Saves ZATCA's answer, then reports it if it is a failure. */
export async function saveAndReport(
  doc: { invoiceId: string; egsUnitId: string; uuid: string; env: OnboardingEnv; kind: string },
  o: IssueOutcome,
): Promise<void> {
  const { newlyRefusedCertificate } = await saveOutcome(doc.egsUnitId, doc.invoiceId, doc.uuid, o)
  try {
    const waiting = o.status === 'signed' || o.status === 'pending_clearance'
    const failure = outcomeFailure(o, { newlyRefusedCertificate, failedTries: waiting ? await failedTries(doc.invoiceId) : 0 })
    if (failure) reportZatcaFailure({ ...failure, env: doc.env, kind: doc.kind })
  } catch (e) {
    console.error('[zatca] failure not reported', (e as Error).message)
  }
}

/** Reports a failure of an invoice the hourly job will try again: once, not every hour. */
export async function reportOnce(invoiceId: string, failure: ZatcaFailureReport): Promise<void> {
  // If the database cannot say, report it.
  if (await noteFailure(invoiceId, failure.code).catch(() => true)) reportZatcaFailure(failure)
}

const codesIn = (list: unknown): string[] =>
  Array.isArray(list) ? list.flatMap((m: { code?: unknown } | null) => (typeof m?.code === 'string' ? [m.code] : [])) : []

/** ZATCA's codes for a refused connection, and the sample document it was about. */
export function onboardingRules(e: OnboardingError): { rules: string[]; kind?: string } {
  const failed = e.code === 'COMPLIANCE_CHECK_FAILED' ? e.details?.[0] : undefined
  if (failed && 'document' in failed) return { rules: failed.codes, kind: failed.document }
  const body = (e.cause as { body?: { code?: unknown; errors?: unknown } } | undefined)?.body
  return { rules: [...codesIn([body]), ...codesIn(body?.errors)] }
}
