/**
 * Glue between EGS onboarding and storage: which ZATCA environment this
 * deployment talks to, who may onboard, and the rows to insert (secrets
 * sealed with envelope encryption before they leave this module).
 */
import { normalizeSaudiVatNumber, validateSaudiVatNumber } from '@zatca/shared'
import { FIRST_INVOICE_PIH } from '@zatca/shared/zatca-phase2'
import { sealCredentialSecrets } from './credential-crypto'
import type { KeyRing, SealedCredentialSecrets } from './credential-crypto'
import type { IssuedCredential, OnboardingEnv, OnboardingResult } from './onboarding'

const ENVS: readonly OnboardingEnv[] = ['sandbox', 'simulation', 'production']

/** ZATCA_ENV unset or unknown = e-invoicing integration disabled. */
export function resolveZatcaEnv(env: Record<string, string | undefined>): OnboardingEnv | null {
  const v = env.ZATCA_ENV?.trim().toLowerCase()
  return ENVS.find((e) => e === v) ?? null
}

/**
 * May this business make a new connection? Anyone may try the test environments.
 * In production, invoices are real: only VAT numbers in ZATCA_PRODUCTION_VAT_NUMBERS
 * (separated by commas), or everyone once it is "all". Missing = nobody.
 * A business already connected keeps working whatever the list says.
 */
export function mayConnect(env: OnboardingEnv, vatNumber: string | null | undefined, vars: Record<string, string | undefined>): boolean {
  if (env !== 'production') return true
  const list = vars.ZATCA_PRODUCTION_VAT_NUMBERS?.trim() ?? ''
  if (list.toLowerCase() === 'all') return true
  return validateSaudiVatNumber(vatNumber ?? '') && list.split(',').map(normalizeSaudiVatNumber).includes(normalizeSaudiVatNumber(vatNumber ?? ''))
}

export interface EgsUnitRow {
  id: string
  businessId: string
  env: OnboardingEnv
  commonName: string
  branchName: string
  egsSerial: string
  invoiceTypeFlags: string
  location: string
  industry: string
  status: 'active'
  lastIcv: number
  lastPih: string
  activeCredentialId: string
  certNotAfter: Date
  vatNumber: string
}

export interface CredentialRow extends SealedCredentialSecrets {
  id: string
  egsUnitId: string
  kind: 'compliance' | 'production'
  requestId: string
  certificateB64: string
  publicKeyMatches: boolean
  issuedAt: Date
  notAfter: Date
}

async function sealAll(
  p: { result: OnboardingResult; ring: KeyRing; newId?: () => string },
  unitId: string,
  newId: () => string,
): Promise<{ credentials: CredentialRow[]; active: CredentialRow }> {
  const seal = async (kind: CredentialRow['kind'], c: IssuedCredential): Promise<CredentialRow> => {
    const id = newId()
    const sealed = await sealCredentialSecrets(
      id,
      { privateKeyPem: p.result.privateKeyPem, binarySecurityToken: c.binarySecurityToken, secret: c.secret },
      p.ring,
    )
    return {
      id,
      egsUnitId: unitId,
      kind,
      requestId: c.requestId,
      certificateB64: c.certificateB64,
      publicKeyMatches: c.publicKeyMatches,
      issuedAt: c.issuedAt,
      notAfter: c.notAfter,
      ...sealed,
    }
  }
  const compliance = p.result.compliance ? await seal('compliance', p.result.compliance) : null
  const active = await seal('production', p.result.production)
  return { credentials: compliance ? [compliance, active] : [active], active }
}

/** Rows for a renewed certificate: the unit, and so its ICV/PIH chain, stays. */
export async function toRenewalRecords(p: { unitId: string; result: OnboardingResult; ring: KeyRing; newId?: () => string }) {
  const { credentials, active } = await sealAll(p, p.unitId, p.newId ?? (() => crypto.randomUUID()))
  return {
    credentials,
    unit: { activeCredentialId: active.id, certNotAfter: active.notAfter, vatNumber: p.result.unit.vatNumber, credentialRejectedAt: null },
  }
}

export async function toEgsRecords(p: {
  businessId: string
  result: OnboardingResult
  ring: KeyRing
  newId?: () => string
}): Promise<{ unit: EgsUnitRow; credentials: CredentialRow[] }> {
  const newId = p.newId ?? (() => crypto.randomUUID())
  const unitId = newId()
  const { credentials, active } = await sealAll(p, unitId, newId)
  const u = p.result.unit
  return {
    unit: {
      id: unitId,
      businessId: p.businessId,
      env: u.env,
      commonName: u.commonName,
      branchName: u.branchName,
      egsSerial: u.egsSerial,
      invoiceTypeFlags: u.invoiceTypeFlags,
      location: u.location,
      industry: u.industry,
      status: 'active',
      // Compliance samples do not advance the production ICV/PIH chain.
      lastIcv: 0,
      lastPih: FIRST_INVOICE_PIH,
      activeCredentialId: active.id,
      certNotAfter: active.notAfter,
      vatNumber: u.vatNumber,
    },
    credentials,
  }
}
