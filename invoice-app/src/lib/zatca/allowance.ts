/**
 * How many invoices a free account may send to ZATCA, in total (Pro: no limit).
 *
 * What counts: one per invoice ZATCA has accepted or that is signed and waiting.
 * What does not: a refused invoice (it gives its place back), any retry, and
 * credit or debit notes. A refused invoice can always be corrected and sent
 * again, and an invoice already sent can always be corrected with a note,
 * whatever the plan: both are legal duties.
 */
export const FREE_ZATCA_INVOICE_LIMIT = 3

export interface PlanRow {
  plan: string
  status: string
}

export const hasActivePro = (e: PlanRow | undefined) => e?.plan === 'pro' && e.status === 'active'

export interface ZatcaAllowance {
  used: number
  /** Null = unlimited. */
  limit: number | null
}

export function zatcaAllowance(entitlement: PlanRow | undefined, used: number): ZatcaAllowance {
  return { used, limit: hasActivePro(entitlement) ? null : FREE_ZATCA_INVOICE_LIMIT }
}

export const allowanceLeft = (a: ZatcaAllowance) => a.limit === null || a.used < a.limit

/** The limit to enforce for this document; null = send it whatever the plan. */
export function limitFor(p: { entitlement: PlanRow | undefined; kind: string; zatcaStatus: string }): number | null {
  if (p.kind !== 'invoice' || p.zatcaStatus === 'rejected') return null
  return hasActivePro(p.entitlement) ? null : FREE_ZATCA_INVOICE_LIMIT
}
