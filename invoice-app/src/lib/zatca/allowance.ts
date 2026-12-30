import { FREE_INVOICE_LIMIT } from '#/lib/billing/free-plan'

/**
 * How many invoices a free account may send to ZATCA each month (Pro: no
 * limit). The same number, and the same calendar month, as saved invoices.
 *
 * What counts: one per invoice ZATCA has accepted or that is signed and
 * waiting, in the month it was first signed. Sending it again, in that month or
 * a later one, does not count again, also when ZATCA refused it at first.
 * What does not: a refused invoice (it gives its place back until it is
 * accepted), and credit or debit notes. A refused invoice can always be
 * corrected and sent again, and an invoice already sent can always be corrected
 * with a note, whatever the plan: both are legal duties.
 */
export const FREE_ZATCA_INVOICE_LIMIT = FREE_INVOICE_LIMIT

export interface PlanRow {
  plan: string
  status: string
}

export const hasActivePro = (e: PlanRow | undefined) => e?.plan === 'pro' && e.status === 'active'

export interface ZatcaAllowance {
  /** This month. */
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
