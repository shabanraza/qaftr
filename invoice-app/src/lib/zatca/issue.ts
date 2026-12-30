/**
 * Sign one invoice at the next ICV/PIH position of its EGS chain, store the
 * signed XML, then clear (standard) or report (simplified) it.
 *
 * The chain is serialized by a compare-and-swap on egs_units.last_icv (see
 * `IssueDeps.claim`): sign at lastIcv + 1, then advance only if nobody else
 * did. A lost race re-reads the chain and re-signs. Once claimed, a document
 * is never re-signed; failed submissions are retried with the same XML. Only a
 * document ZATCA refused is replaced, by a new one at the next position.
 */
import { ZatcaApiError, buildInvoiceXml, invoiceTypeName, signInvoice, verifySignedInvoice } from '@zatca/shared/zatca-phase2'
import type { SubmissionResult, ZatcaClient, ZatcaCredentials, ZatcaInvoiceSubtype } from '@zatca/shared/zatca-phase2'
import type { SignedParties } from '#/db/schema'
import { InvoiceMappingError } from './invoice-mapping'
import type { InvoiceMappingErrorCode, ZatcaDocument } from './invoice-mapping'

export type ZatcaIssueStatus =
  | 'signed'
  | 'reported'
  | 'reported_with_warnings'
  | 'cleared'
  | 'cleared_with_warnings'
  | 'rejected'
  | 'pending_clearance'

export interface ChainClaim {
  kind: 'invoice' | 'credit-note' | 'debit-note'
  prevIcv: number
  icv: number
  pih: string
  invoiceHash: string
  uuid: string
  subtype: ZatcaInvoiceSubtype
  invoiceTypeName: string
  qrPayload: string
  signedXmlKey: string
  issueDateKsa: string
  issueTimeKsa: string
  supplyDate: string | null
  signedAt: Date
  reportDueAt: Date | null
  parties: SignedParties
}

export interface IssueOutcome {
  status: ZatcaIssueStatus
  endpoint: 'reporting' | 'clearance'
  attempt: number
  httpStatus: number
  submissionStatus: string
  warnings: SubmissionResult['warnings']
  errors: SubmissionResult['errors']
  clearedXmlKey?: string
  /** ZATCA's stamped copy itself, when the XML store could not take it. */
  clearedXmlPending?: string
  /** For cleared invoices: the QR from ZATCA's stamped copy. */
  qrPayload?: string
  reportedAt?: Date
  lastError?: { codes: string[]; messages: Array<{ code: string; message: string }>; retryable: boolean; httpStatus: number }
  /** ZATCA answered 401: the certificate must be renewed before anything else can be sent. */
  credentialRejected: boolean
  requestedAt: Date
  respondedAt: Date
}

export interface IssueDeps {
  readChain(): Promise<{ lastIcv: number; lastPih: string }>
  /** Atomically: advance the chain from prevIcv to icv and mark the invoice signed. False = lost the race. */
  claim(c: ChainClaim): Promise<boolean>
  putXml(key: string, xml: string): Promise<void>
  client: Pick<ZatcaClient, 'reportInvoice' | 'clearInvoice'>
  saveOutcome(o: IssueOutcome): Promise<void>
}

export interface SigningCredential extends ZatcaCredentials {
  certificateB64: string
  privateKey: Uint8Array
  notAfter?: Date
}

export type IssueErrorCode = InvoiceMappingErrorCode | 'CHAIN_BUSY' | 'INVOICE_INVALID' | 'SIGNATURE_CHECK_FAILED' | 'ZATCA_FREE_LIMIT' | 'CREDIT_EXCEEDS_INVOICE'

export class IssueError extends Error {
  readonly code: IssueErrorCode
  constructor(code: IssueErrorCode, cause?: unknown) {
    super(code, { cause })
    this.name = 'IssueError'
    this.code = code
  }
}

const MAX_CLAIM_ATTEMPTS = 3
const REPORT_WINDOW_MS = 24 * 60 * 60 * 1000

export function qrFromXml(xml: string): string | undefined {
  const m = xml.match(
    /<cac:AdditionalDocumentReference>\s*<cbc:ID>QR<\/cbc:ID>[\s\S]*?<cbc:EmbeddedDocumentBinaryObject[^>]*>([^<]+)<\/cbc:EmbeddedDocumentBinaryObject>/,
  )
  return m?.[1]?.trim()
}

type Attempt = SubmissionResult & { credentialRejected?: boolean }

/** A failed call says nothing about the document, so it is never a rejection. */
async function submitSafely(fn: () => Promise<SubmissionResult>): Promise<Attempt> {
  try {
    return await fn()
  } catch (e) {
    const err = e as Partial<ZatcaApiError>
    if (e instanceof ZatcaApiError || err.name === 'ZatcaApiError') {
      return {
        ok: false,
        rejected: false,
        httpStatus: err.httpStatus ?? 0,
        status: '',
        info: [],
        warnings: [],
        errors: [],
        retryable: err.retryable ?? true,
        credentialRejected: err.credentialRejected ?? false,
      }
    }
    throw e
  }
}

export async function issueInvoice(p: {
  deps: IssueDeps
  credential: SigningCredential
  /** R2 key prefix, e.g. zatca/{businessId}/{egsUnitId} */
  keyPrefix: string
  build: (chain: { icv: number; pih: string }, uuid: string, now: Date) => ZatcaDocument
  now?: () => Date
  uuid?: () => string
  /** False only for ZATCA's sandbox, which gives every developer the same certificate. */
  requireOwnCertificate?: boolean
  /** Keeps the first deadline when a refused simplified invoice is sent again. */
  reportDueAt?: Date | null
  attempt?: number
}): Promise<{ status: ZatcaIssueStatus; claim: ChainClaim }> {
  const now = p.now ?? (() => new Date())
  const uuid = (p.uuid ?? (() => crypto.randomUUID()))()
  const { deps, credential } = p

  let claim: ChainClaim | null = null
  let signedXml = ''
  for (let attempt = 0; attempt < MAX_CLAIM_ATTEMPTS && !claim; attempt++) {
    const chain = await deps.readChain()
    const at = now()
    let doc: ZatcaDocument
    let xml: string
    try {
      doc = p.build({ icv: chain.lastIcv + 1, pih: chain.lastPih }, uuid, at)
      xml = buildInvoiceXml(doc.input, { now: at })
    } catch (e) {
      if (e instanceof InvoiceMappingError) throw new IssueError(e.code, e)
      if ((e as Error).name === 'ZatcaInvoiceValidationError') throw new IssueError('INVOICE_INVALID', e)
      throw e
    }
    const signed = signInvoice({
      xml,
      certificate: credential.certificateB64,
      privateKey: credential.privateKey,
      signingTime: at,
    })
    // ZATCA's sandbox accepts broken signatures, so check our own work before using a chain position.
    const check = verifySignedInvoice(signed.signedXml)
    const sound = check.invoiceHashMatches && check.signedPropertiesMatches && check.certificateDigestMatches
    if (!sound || (!check.signatureValid && (p.requireOwnCertificate ?? true))) throw new IssueError('SIGNATURE_CHECK_FAILED')
    const candidate: ChainClaim = {
      kind: doc.input.kind,
      prevIcv: chain.lastIcv,
      icv: doc.input.icv,
      pih: doc.input.pih,
      invoiceHash: signed.invoiceHash,
      uuid,
      subtype: doc.subtype,
      invoiceTypeName: invoiceTypeName(doc.subtype, doc.input.flags),
      qrPayload: signed.qr,
      signedXmlKey: `${p.keyPrefix}/${doc.input.icv}-${uuid}.xml`,
      issueDateKsa: doc.issueDateKsa,
      issueTimeKsa: doc.issueTimeKsa,
      supplyDate: doc.input.supplyDate ?? null,
      signedAt: at,
      reportDueAt: doc.subtype === 'simplified' ? (p.reportDueAt ?? new Date(at.getTime() + REPORT_WINDOW_MS)) : null,
      parties: doc.parties,
    }
    // Store first: an orphaned object (lost race) is harmless, a claimed invoice without its XML is not.
    await deps.putXml(candidate.signedXmlKey, signed.signedXml)
    if (await deps.claim(candidate)) {
      claim = candidate
      signedXml = signed.signedXml
    }
  }
  if (!claim) throw new IssueError('CHAIN_BUSY')

  const status = await submitClaimed({ deps, credential, claim, signedXml, now, attempt: p.attempt })
  return { status, claim }
}

export const clearedKey = (signedXmlKey: string) => signedXmlKey.replace(/\.xml$/, '-cleared.xml')

/** Clear or report an already-signed invoice (also used by retries). */
export async function submitClaimed(p: {
  deps: Pick<IssueDeps, 'client' | 'putXml' | 'saveOutcome'>
  credential: ZatcaCredentials
  claim: Pick<ChainClaim, 'invoiceHash' | 'uuid' | 'subtype' | 'signedXmlKey'>
  signedXml: string
  now?: () => Date
  attempt?: number
}): Promise<ZatcaIssueStatus> {
  const now = p.now ?? (() => new Date())
  const creds = { binarySecurityToken: p.credential.binarySecurityToken, secret: p.credential.secret }
  const doc = { invoiceHash: p.claim.invoiceHash, uuid: p.claim.uuid, signedXml: p.signedXml }
  const requestedAt = now()

  let endpoint: IssueOutcome['endpoint'] = p.claim.subtype === 'standard' ? 'clearance' : 'reporting'
  let result: Attempt = await submitSafely(() =>
    endpoint === 'clearance' ? p.deps.client.clearInvoice(creds, doc) : p.deps.client.reportInvoice(creds, doc),
  )
  if (endpoint === 'clearance' && result.httpStatus === 303) {
    endpoint = 'reporting'
    result = await submitSafely(() => p.deps.client.reportInvoice(creds, doc))
  }

  const warned = result.status === 'WARNING' || result.warnings.length > 0
  let status: ZatcaIssueStatus
  if (result.ok) {
    if (endpoint === 'clearance') status = warned ? 'cleared_with_warnings' : 'cleared'
    else status = warned ? 'reported_with_warnings' : 'reported'
  } else if (result.rejected) {
    status = 'rejected'
  } else {
    status = p.claim.subtype === 'standard' ? 'pending_clearance' : 'signed'
  }

  const outcome: IssueOutcome = {
    status,
    endpoint,
    attempt: p.attempt ?? 1,
    httpStatus: result.httpStatus,
    submissionStatus: result.status,
    warnings: result.warnings,
    errors: result.errors,
    requestedAt,
    respondedAt: now(),
    credentialRejected: result.credentialRejected ?? false,
  }
  if (result.ok && endpoint === 'reporting') outcome.reportedAt = outcome.respondedAt
  if (result.ok && result.clearedInvoiceXml) {
    const key = clearedKey(p.claim.signedXmlKey)
    try {
      await p.deps.putXml(key, result.clearedInvoiceXml)
      outcome.clearedXmlKey = key
    } catch (e) {
      // ZATCA has cleared it, and gives the stamped copy only now: keep both facts.
      console.error('[zatca] cleared XML not stored yet', { key, error: (e as Error).message })
      outcome.clearedXmlPending = result.clearedInvoiceXml
    }
    outcome.qrPayload = qrFromXml(result.clearedInvoiceXml)
  }
  if (!result.ok) {
    outcome.lastError = {
      codes: result.errors.map((m) => m.code).filter(Boolean),
      messages: result.errors.slice(0, 10).map((m) => ({ code: m.code, message: m.message.slice(0, 500) })),
      retryable: !result.rejected,
      httpStatus: result.httpStatus,
    }
  }
  await p.deps.saveOutcome(outcome)
  return status
}
