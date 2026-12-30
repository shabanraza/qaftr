import type { OnboardingEnv } from './onboarding'

/** Why the device cannot sign now, if it cannot. */
export function unitProblem(
  unit: { env: OnboardingEnv; vatNumber: string | null; credentialRejectedAt: Date | null; certNotAfter: Date | null },
  businessVat: string | null,
  now: Date,
): 'VAT_NUMBER_CHANGED' | 'CERT_EXPIRED' | 'RECONNECT_REQUIRED' | null {
  // The sandbox signs as ZATCA's example taxpayer, never as this business.
  if (unit.env !== 'sandbox' && unit.vatNumber && businessVat && unit.vatNumber !== businessVat) return 'VAT_NUMBER_CHANGED'
  if (unit.certNotAfter && unit.certNotAfter <= now) return 'CERT_EXPIRED'
  if (unit.credentialRejectedAt) return 'RECONNECT_REQUIRED'
  return null
}
