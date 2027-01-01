import { sellerZatcaReadiness } from '@zatca/shared'
import type { PartyProfileInput } from '@zatca/shared'
import { ZATCA_SANDBOX_OTP } from '@zatca/shared/zatca-phase2'
import { zatcaAllowance } from './allowance'
import { mayConnect } from './egs-records'
import { unitProblem } from './unit-problem'
import type { OnboardingEnv } from './onboarding'

export type StatusBusiness = Omit<PartyProfileInput, 'name' | 'country' | 'idScheme' | 'idValue'> & { nameAr: string }

/** What the Settings page and invoice screens need to know about the ZATCA connection. */
export function buildZatcaStatus<Unit extends { vatNumber: string | null; credentialRejectedAt: Date | null; certNotAfter: Date | null }>(p: {
  env: OnboardingEnv | null
  business: StatusBusiness | undefined
  entitlement: { plan: string; status: string } | undefined
  unit: Unit | undefined
  /** Invoices holding a place in this month's free allowance. */
  used: number
  now?: Date
  /** The deployment's settings; process.env unless a test gives its own. */
  vars?: Record<string, string | undefined>
}) {
  const unit = p.env && p.business ? (p.unit ?? null) : null
  const open = p.env && (unit || mayConnect(p.env, p.business?.vatNumber, p.vars ?? process.env))
  return {
    env: p.env,
    gate: !p.env ? ('ZATCA_DISABLED' as const) : open ? null : ('ZATCA_NOT_OPEN' as const),
    hasBusiness: Boolean(p.business),
    sellerReady: p.business ? sellerZatcaReadiness({ ...p.business, name: p.business.nameAr }).ready : false,
    sandboxOtp: p.env === 'sandbox' ? ZATCA_SANDBOX_OTP : null,
    allowance: zatcaAllowance(p.entitlement, p.used),
    /** Why the connected device cannot sign now; null = ready. */
    problem: unit && p.env ? unitProblem({ ...unit, env: p.env }, p.business?.vatNumber ?? null, p.now ?? new Date()) : null,
    unit,
  }
}
