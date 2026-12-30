import { sellerZatcaReadiness } from '@zatca/shared'
import type { PartyProfileInput } from '@zatca/shared'
import { ZATCA_SANDBOX_OTP } from '@zatca/shared/zatca-phase2'
import { zatcaAllowance } from './allowance'
import { onboardingGate } from './egs-records'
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
}) {
  const unit = p.env && p.business ? (p.unit ?? null) : null
  return {
    env: p.env,
    gate: onboardingGate({ env: p.env }),
    hasBusiness: Boolean(p.business),
    sellerReady: p.business ? sellerZatcaReadiness({ ...p.business, name: p.business.nameAr }).ready : false,
    sandboxOtp: p.env === 'sandbox' ? ZATCA_SANDBOX_OTP : null,
    allowance: zatcaAllowance(p.entitlement, p.used),
    /** Why the connected device cannot sign now; null = ready. */
    problem: unit && p.env ? unitProblem({ ...unit, env: p.env }, p.business?.vatNumber ?? null, p.now ?? new Date()) : null,
    unit,
  }
}
