/**
 * EGS onboarding and certificate renewal with ZATCA (Phase 2): key pair → CSR → compliance CSID (OTP)
 * → 6 signed compliance documents → production CSID.
 *
 * Pure orchestration: the ZATCA client, key generator, clock and UUIDs are
 * injected. Nothing here touches the database; the caller seals the returned
 * private key and secrets (credential-crypto) before persisting them.
 */
import { normalizePartyInput, sellerZatcaReadiness } from '@zatca/shared'
import type { PartyIssue } from '@zatca/shared'
import {
  FIRST_INVOICE_PIH,
  ZatcaApiError,
  buildInvoiceXml,
  buildZatcaCsr,
  certificateFromBinarySecurityToken,
  egsSerialNumber,
  generateZatcaKeyPair,
  privateKeyToPem,
  signInvoice,
} from '@zatca/shared/zatca-phase2'
import type {
  CsidResult,
  ZatcaBuyer,
  ZatcaClient,
  ZatcaCredentials,
  ZatcaDocumentKind,
  ZatcaInvoiceInput,
  ZatcaInvoiceSubtype,
  ZatcaKeyPair,
  ZatcaSeller,
} from '@zatca/shared/zatca-phase2'

import { riyadhDateTime } from './riyadh-time'

export type OnboardingEnv = 'sandbox' | 'simulation' | 'production'

/** Documented developer-portal sandbox taxpayer (not a real VAT number). */
export const ZATCA_SANDBOX_VAT = '399999999900003'
/** Constructed buyer for the standard (B2B) compliance samples. */
const SAMPLE_BUYER_VAT = '399999999800003'

export interface OnboardingSeller {
  businessId: string
  nameAr: string | null
  nameEn: string | null
  vatNumber: string | null
  crNumber: string | null
  street: string | null
  buildingNumber: string | null
  additionalNumber: string | null
  district: string | null
  city: string | null
  postalCode: string | null
}

export type OnboardingErrorCode =
  | 'SELLER_NOT_READY'
  | 'OTP_INVALID'
  | 'INDUSTRY_REQUIRED'
  | 'OTP_REJECTED'
  | 'CSR_REJECTED'
  | 'COMPLIANCE_CHECK_FAILED'
  | 'PRODUCTION_CSID_FAILED'
  | 'ZATCA_UNAVAILABLE'

export interface ComplianceFailure {
  document: string
  codes: string[]
}

export class OnboardingError extends Error {
  readonly code: OnboardingErrorCode
  readonly retryable: boolean
  readonly details?: PartyIssue[] | ComplianceFailure[]
  constructor(code: OnboardingErrorCode, opts: { retryable?: boolean; details?: PartyIssue[] | ComplianceFailure[]; cause?: unknown } = {}) {
    super(code, { cause: opts.cause })
    this.name = 'OnboardingError'
    this.code = code
    this.retryable = opts.retryable ?? false
    this.details = opts.details
  }
}

export interface IssuedCredential {
  requestId: string
  binarySecurityToken: string
  secret: string
  certificateB64: string
  issuedAt: Date
  notAfter: Date
  /** False in the sandbox, whose production CSID is not bound to our key. */
  publicKeyMatches: boolean
}

export interface OnboardingResult {
  unit: {
    env: OnboardingEnv
    commonName: string
    branchName: string
    egsSerial: string
    invoiceTypeFlags: '1100'
    location: string
    industry: string
    organizationName: string
    vatNumber: string
  }
  privateKeyPem: string
  /** Null when a renewal needed no compliance checks. */
  compliance: IssuedCredential | null
  production: IssuedCredential
}

/** What stays the same when a device gets a new certificate. */
export type DeviceIdentity = Pick<OnboardingResult['unit'], 'commonName' | 'egsSerial' | 'branchName' | 'industry' | 'location'>

export interface OnboardEgsInput {
  seller: OnboardingSeller
  env: OnboardingEnv
  otp: string
  industry: string
  branchName?: string
  client: ZatcaClient
  generateKeyPair?: () => ZatcaKeyPair
  now?: () => Date
  uuid?: () => string
}

const COMPLIANCE_DOCS: ReadonlyArray<readonly [ZatcaInvoiceSubtype, ZatcaDocumentKind]> = [
  ['simplified', 'invoice'],
  ['simplified', 'credit-note'],
  ['simplified', 'debit-note'],
  ['standard', 'invoice'],
  ['standard', 'credit-note'],
  ['standard', 'debit-note'],
]

const SAMPLE_BUYER: ZatcaBuyer = {
  registrationName: 'Sample Buyer Co',
  vatNumber: SAMPLE_BUYER_VAT,
  address: {
    street: 'Prince Sultan St',
    buildingNumber: '4321',
    district: 'Al Rawdah',
    city: 'Jeddah',
    postalCode: '23435',
    country: 'SA',
  },
}

const NOTE_REASON: Record<ZatcaDocumentKind, string | undefined> = {
  invoice: undefined,
  'credit-note': 'Returned goods',
  'debit-note': 'Price adjustment',
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

function issued(c: CsidResult, keyPair: ZatcaKeyPair): IssuedCredential {
  const cert = certificateFromBinarySecurityToken(c.binarySecurityToken)
  return {
    requestId: c.requestId,
    binarySecurityToken: c.binarySecurityToken,
    secret: c.secret,
    certificateB64: cert.base64,
    issuedAt: cert.notBefore,
    notAfter: cert.notAfter,
    publicKeyMatches: bytesEqual(cert.publicKey, keyPair.publicKey),
  }
}

function zatcaFailure(e: unknown, fallback: OnboardingErrorCode): OnboardingError {
  if (e instanceof ZatcaApiError && (e.retryable || e.httpStatus === 0)) {
    return new OnboardingError('ZATCA_UNAVAILABLE', { retryable: true, cause: e })
  }
  return new OnboardingError(fallback, { cause: e })
}

/**
 * Technical guideline v2 §3.3.3: for a VAT group (11th digit of the VAT number
 * is 1) the organisation unit must be the member's 10-digit TIN.
 */
function organizationUnit(vatNumber: string, branchName: string | undefined): string {
  return vatNumber[10] === '1' ? vatNumber.slice(0, 10) : branchName?.trim() || 'Head Office'
}

/** Checks the form and the business profile, then makes a key and certificate request. */
function prepare(input: Omit<OnboardEgsInput, 'client'>, device?: DeviceIdentity) {
  const now = input.now ?? (() => new Date())
  const uuid = input.uuid ?? (() => crypto.randomUUID())
  const readiness = sellerZatcaReadiness({ ...input.seller, name: input.seller.nameAr })
  if (!readiness.ready) throw new OnboardingError('SELLER_NOT_READY', { details: readiness.issues })
  const otp = input.otp.trim()
  if (!/^\d{6}$/.test(otp)) throw new OnboardingError('OTP_INVALID')
  const industry = input.industry.trim()
  if (!industry) throw new OnboardingError('INDUSTRY_REQUIRED')

  const p = normalizePartyInput({ ...input.seller, name: input.seller.nameAr })
  const vatNumber = input.env === 'sandbox' ? ZATCA_SANDBOX_VAT : p.vatNumber!
  const serial = uuid()
  const unit: OnboardingResult['unit'] = {
    env: input.env,
    commonName: `Qaftr-EGS-${serial.slice(0, 8)}`,
    egsSerial: egsSerialNumber({ solutionName: 'Qaftr', model: 'Web', serial }),
    invoiceTypeFlags: '1100',
    location: p.city!,
    industry,
    organizationName: p.name!,
    vatNumber,
    ...device,
    branchName: organizationUnit(vatNumber, device?.branchName ?? input.branchName),
  }
  const keyPair = (input.generateKeyPair ?? generateZatcaKeyPair)()
  const csr = buildZatcaCsr(
    {
      environment: input.env,
      commonName: unit.commonName,
      organizationName: unit.organizationName,
      organizationUnitName: unit.branchName,
      egsSerialNumber: unit.egsSerial,
      vatNumber,
      invoiceTypes: unit.invoiceTypeFlags,
      location: unit.location,
      industry: unit.industry,
    },
    keyPair.privateKey,
  )
  const seller: ZatcaSeller = {
    registrationName: unit.organizationName,
    vatNumber,
    otherId: { scheme: 'CRN', value: p.crNumber! },
    address: {
      street: p.street!,
      buildingNumber: p.buildingNumber!,
      ...(p.additionalNumber ? { plotIdentification: p.additionalNumber } : {}),
      district: p.district!,
      city: p.city!,
      postalCode: p.postalCode!,
      country: 'SA',
    },
  }
  return { now, uuid, otp, unit, keyPair, csrBase64: csr.base64ForApi, seller }
}

type Prepared = ReturnType<typeof prepare>

/** ZATCA refused the code or the certificate request. */
function requestFailure(e: unknown): OnboardingError {
  if (e instanceof ZatcaApiError && !e.retryable && e.httpStatus >= 400 && e.httpStatus < 500) {
    const aboutOtp = JSON.stringify(e.body ?? '').toLowerCase().includes('otp')
    return new OnboardingError(aboutOtp ? 'OTP_REJECTED' : 'CSR_REJECTED', { cause: e })
  }
  return zatcaFailure(e, 'CSR_REJECTED')
}

/** The six signed sample documents, chained by ICV/PIH from the first-invoice hash. */
async function passComplianceChecks(client: ZatcaClient, ccsid: CsidResult, compliance: IssuedCredential, p: Prepared): Promise<void> {
  const at = p.now()
  const { date: issueDate, time: issueTime } = riyadhDateTime(at)
  let pih = FIRST_INVOICE_PIH
  let icv = 0
  for (const [subtype, kind] of COMPLIANCE_DOCS) {
    icv += 1
    const doc: ZatcaInvoiceInput = {
      kind,
      subtype,
      id: `CMP-${icv}`,
      uuid: p.uuid(),
      issueDate,
      issueTime,
      icv,
      pih,
      seller: p.seller,
      paymentMeansCode: '10',
      lines: [{ name: 'Compliance sample item', quantity: 1, unitPrice: 100, vatCategory: 'S', vatRate: 15 }],
      ...(subtype === 'standard' ? { supplyDate: issueDate, buyer: SAMPLE_BUYER } : {}),
      ...(kind === 'invoice'
        ? {}
        : { billingReference: { invoiceId: subtype === 'standard' ? 'CMP-4' : 'CMP-1' }, noteReason: NOTE_REASON[kind] }),
    }
    const signed = signInvoice({
      xml: buildInvoiceXml(doc, { now: at }),
      certificate: compliance.certificateB64,
      privateKey: p.keyPair.privateKey,
      signingTime: at,
    })
    let result
    try {
      result = await client.checkComplianceInvoice(ccsid, { invoiceHash: signed.invoiceHash, uuid: doc.uuid, signedXml: signed.signedXml })
    } catch (e) {
      throw zatcaFailure(e, 'COMPLIANCE_CHECK_FAILED')
    }
    if (!result.ok) {
      throw new OnboardingError('COMPLIANCE_CHECK_FAILED', {
        details: [{ document: `${subtype}-${kind}`, codes: result.errors.map((m) => m.code).filter(Boolean) }],
      })
    }
    pih = signed.invoiceHash
  }
}

/** Compliance certificate → compliance checks → production certificate. */
async function certify(client: ZatcaClient, ccsid: CsidResult, p: Prepared): Promise<OnboardingResult> {
  const compliance = issued(ccsid, p.keyPair)
  await passComplianceChecks(client, ccsid, compliance, p)
  let pcsid: CsidResult
  try {
    const creds = { binarySecurityToken: ccsid.binarySecurityToken, secret: ccsid.secret }
    pcsid = await client.requestProductionCsid(creds, { complianceRequestId: ccsid.requestId })
  } catch (e) {
    throw zatcaFailure(e, 'PRODUCTION_CSID_FAILED')
  }
  return finish(pcsid, compliance, p)
}

function finish(pcsid: CsidResult, compliance: IssuedCredential | null, p: Prepared): OnboardingResult {
  const production = issued(pcsid, p.keyPair)
  // Every document signed for someone else's certificate would be refused.
  if (!production.publicKeyMatches && p.unit.env !== 'sandbox') throw new OnboardingError('PRODUCTION_CSID_FAILED')
  return { unit: p.unit, privateKeyPem: privateKeyToPem(p.keyPair.privateKey), compliance, production }
}

async function register(client: ZatcaClient, p: Prepared): Promise<OnboardingResult> {
  let ccsid: CsidResult
  try {
    ccsid = await client.requestComplianceCsid({ csrBase64: p.csrBase64, otp: p.otp })
  } catch (e) {
    throw requestFailure(e)
  }
  return certify(client, ccsid, p)
}

export async function onboardEgs(input: OnboardEgsInput): Promise<OnboardingResult> {
  return register(input.client, prepare(input))
}

/**
 * New key and certificate for a connected device; its invoice chain continues.
 * If ZATCA no longer accepts the current certificate (expired or revoked), the
 * same device is registered again with the same code.
 */
export async function renewEgs(
  input: Omit<OnboardEgsInput, 'industry' | 'branchName'> & { unit: DeviceIdentity; current: ZatcaCredentials },
): Promise<OnboardingResult> {
  const p = prepare({ ...input, industry: input.unit.industry }, input.unit)
  let csid: CsidResult
  try {
    const current = { binarySecurityToken: input.current.binarySecurityToken, secret: input.current.secret }
    csid = await input.client.renewProductionCsid(current, { csrBase64: p.csrBase64, otp: p.otp })
  } catch (e) {
    if (e instanceof ZatcaApiError && e.credentialRejected) return register(input.client, p)
    throw requestFailure(e)
  }
  return csid.complianceRequired ? certify(input.client, csid, p) : finish(csid, null, p)
}
