/**
 * How a stored invoice is shown, given where it was sent. Two rules every
 * screen and the mobile app rely on:
 *  - only a document sent to ZATCA proper changes what the customer sees; one
 *    sent to a test environment is a test, signed with example data;
 *  - a tax invoice of a business connected to ZATCA proper goes to the customer
 *    only after ZATCA clears it (detailed guideline §6.4, technical guideline v2
 *    §4.3.2). A test connection never holds a real invoice.
 */
import type { SaudiInvoiceType } from '@zatca/shared'
import type { invoices } from '#/db/schema'
import type { OnboardingEnv } from './onboarding'
import { isUnsent } from './document-kind'
import { riyadhDateTime, riyadhInstant } from './riyadh-time'

type Row = typeof invoices.$inferSelect

export interface ViewUnit {
  id: string
  env: OnboardingEnv
  status: string
  createdAt: Date
}

/** Cleared; or reported, when ZATCA has switched clearance off (HTTP 303). */
const ACCEPTED = new Set(['cleared', 'cleared_with_warnings', 'reported', 'reported_with_warnings'])

/** When the business connected to this environment; null = it has no active device there. */
export function connectedSince(units: ViewUnit[], env: OnboardingEnv | null): Date | null {
  const here = units.filter((u) => u.env === env)
  if (!here.some((u) => u.status === 'active')) return null
  return new Date(Math.min(...here.map((u) => u.createdAt.getTime())))
}

/** The row as the browser gets it. `units` are the devices of the invoice's business. */
export function viewInvoice<T extends Row>(row: T, units: ViewUnit[], env: OnboardingEnv | null) {
  // Never sent to the browser: a whole XML document.
  const { clearedXmlPending: _, ...invoice } = row
  const sentTo = units.find((u) => u.id === row.egsUnitId)?.env ?? null
  const live = sentTo === 'production'
  const base = {
    ...invoice,
    /** Sent, or about to be sent, to a test environment. */
    zatcaTest: sentTo ? !live : env !== 'production' && connectedSince(units, env) !== null,
    zatcaParties: live ? invoice.zatcaParties : null,
    qrPayload: live ? invoice.qrPayload : null,
    /** Cleared, but ZATCA's stamped copy was never received or kept. */
    clearedXmlMissing: ['cleared', 'cleared_with_warnings'].includes(row.zatcaStatus) && !row.clearedXmlKey && !row.clearedXmlPending,
    /** The date printed on the invoice: the e-invoice's own once ZATCA has one (BT-2). */
    documentDate: live && row.issueDateKsa && row.issueTimeKsa ? new Date(riyadhInstant(row.issueDateKsa, row.issueTimeKsa)) : row.issueDate,
  }
  const view = {
    ...base,
    /** The user's own date, when the printed one is another day. Reports go by it. */
    enteredDate: riyadhDateTime(base.documentDate).date === riyadhDateTime(row.issueDate).date ? null : row.issueDate,
    /** Signed at some time, also as a test: the server refuses to delete or correct it. */
    locked: row.icv !== null || !isUnsent(row.zatcaStatus),
  }
  if (!env || !sentTo || sentTo === env) return view
  // Tested earlier, before this deployment moved on: here it was never sent.
  return { ...view, zatcaTest: env !== 'production', zatcaStatus: 'not_required' as const, zatcaLastError: null, icv: null, zatcaSubtype: null, clearedXmlMissing: false }
}

/** For a page where the invoice is not saved yet (the `zatca.status` answer): the same rule, before there is a row. */
export const clearsFirst = (status: { env: OnboardingEnv | null; unit: object | null } | undefined) =>
  status?.env === 'production' && status.unit !== null

/** True while a tax invoice of a connected business may not be given to the customer. */
export function heldForClearance(
  invoice: Pick<Row, 'zatcaStatus' | 'status' | 'createdAt'>,
  type: SaudiInvoiceType,
  units: ViewUnit[],
  env: OnboardingEnv | null,
): boolean {
  if (env !== 'production' || type !== 'standard' || ACCEPTED.has(invoice.zatcaStatus)) return false
  const since = connectedSince(units, env)
  if (!since) return ['signed', 'pending_clearance', 'rejected'].includes(invoice.zatcaStatus)
  // Issued before the business connected: the customer has had it since.
  return !(invoice.zatcaStatus === 'not_required' && invoice.status !== 'draft' && invoice.createdAt < since)
}
