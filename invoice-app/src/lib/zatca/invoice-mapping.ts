/**
 * Maps a saved Qaftr invoice (DB rows) to a ZATCA UBL input for one EGS
 * chain position. Decides standard (B2B) vs simplified (B2C) from the client,
 * freezes the issue date/time in Riyadh time, and refuses documents whose
 * e-invoice totals would differ from what the customer already sees.
 */
import { buyerStandardReadiness, checkSavedTotals, normalizePartyInput, sellerZatcaReadiness } from '@zatca/shared'
import type { PartyIssue } from '@zatca/shared'
import { SAUDI_VAT_RE, computeZatcaTotals } from '@zatca/shared/zatca-phase2'
import type { BuyerIdScheme, ZatcaBuyer, ZatcaInvoiceInput, ZatcaInvoiceSubtype, ZatcaLineInput, ZatcaVatCategory } from '@zatca/shared/zatca-phase2'
import type { SignedParties } from '#/db/schema'
import type { OnboardingEnv } from './onboarding'
import { documentNumber } from './document-kind'
import { ZATCA_SANDBOX_VAT } from './onboarding'
import { riyadhDateTime } from './riyadh-time'

type Text = string | null

export interface MappingInput {
  env: OnboardingEnv
  invoice: {
    seqNumber: number
    subtotal: string
    vatAmount: string
    total: string
    notes: Text
    /** The date the user put on the invoice. */
    issueDate?: Date
    /** YYYY-MM-DD, when the user gave one. */
    supplyDate?: Text
  }
  items: Array<{
    description: string
    qty: string
    unitPrice: string
    lineTotal: string
    vatCategory: ZatcaVatCategory
    vatRate: string
    exemptionCode: Text
    exemptionReason: Text
    discountPerUnit: Text
  }>
  business: {
    nameAr: Text
    nameEn: Text
    vatNumber: Text
    crNumber: Text
    street: Text
    buildingNumber: Text
    additionalNumber: Text
    district: Text
    city: Text
    postalCode: Text
  }
  client: {
    name: Text
    vatNumber: Text
    country: Text
    idScheme: Text
    idValue: Text
    street: Text
    buildingNumber: Text
    additionalNumber: Text
    district: Text
    city: Text
    postalCode: Text
  } | null
  chain: { icv: number; pih: string }
  uuid: string
  now: Date
  /**
   * A refused simplified document sent again keeps the date and time of the
   * sale; a standard one is issued anew (ZATCA technical guideline v2, FAQ).
   */
  firstIssued?: { date: string; time: string }
  /** Set for credit/debit notes: the original invoice they correct. */
  note?: {
    kind: 'credit-note' | 'debit-note'
    originalNumber: string
    originalSubtype: ZatcaInvoiceSubtype
    reason: string
  }
}

export type InvoiceMappingErrorCode = 'SELLER_NOT_READY' | 'BUYER_NOT_READY' | 'INVOICE_TOTALS_MISMATCH' | 'LINE_TOTALS_MISMATCH'

export class InvoiceMappingError extends Error {
  readonly code: InvoiceMappingErrorCode
  readonly issues?: PartyIssue[]
  constructor(code: InvoiceMappingErrorCode, issues?: PartyIssue[]) {
    super(code)
    this.name = 'InvoiceMappingError'
    this.code = code
    this.issues = issues
  }
}

export interface ZatcaDocument {
  input: ZatcaInvoiceInput
  subtype: ZatcaInvoiceSubtype
  issueDateKsa: string
  issueTimeKsa: string
  /** Seller and buyer exactly as they appear in the document. */
  parties: SignedParties
}

/** BR-KSA-08/14: other IDs are letters and digits only. */
const idChars = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, '')

const money = (s: string) => Number(s).toFixed(2)

function signedParties({ business: b, client: c }: MappingInput, sellerVat: string): SignedParties {
  const address = (p: Record<'street' | 'buildingNumber' | 'additionalNumber' | 'district' | 'city' | 'postalCode', Text>) => ({
    street: p.street,
    buildingNumber: p.buildingNumber,
    additionalNumber: p.additionalNumber,
    district: p.district,
    city: p.city,
    postalCode: p.postalCode,
  })
  return {
    seller: { nameAr: b.nameAr ?? '', nameEn: b.nameEn, vatNumber: sellerVat, crNumber: b.crNumber, ...address(b) },
    buyer: c?.name
      ? { name: c.name, vatNumber: c.vatNumber, country: c.country, idScheme: c.idScheme, idValue: c.idValue, ...address(c) }
      : null,
  }
}

export function toZatcaDocument(m: MappingInput): ZatcaDocument {
  const sellerReady = sellerZatcaReadiness({ ...m.business, name: m.business.nameAr })
  if (!sellerReady.ready) throw new InvoiceMappingError('SELLER_NOT_READY', sellerReady.issues)
  const s = normalizePartyInput({ ...m.business, name: m.business.nameAr })

  const c = m.client ? normalizePartyInput(m.client) : null
  // A note always has its original invoice's subtype.
  const subtype: ZatcaInvoiceSubtype = m.note
    ? m.note.originalSubtype
    : c && (c.vatNumber || (c.idScheme && c.idValue))
      ? 'standard'
      : 'simplified'
  const isB2b = subtype === 'standard'

  let buyer: ZatcaBuyer | undefined
  if (isB2b && !c) throw new InvoiceMappingError('BUYER_NOT_READY')
  if (isB2b && c) {
    const ready = buyerStandardReadiness(m.client!)
    if (!ready.ready) throw new InvoiceMappingError('BUYER_NOT_READY', ready.issues)
    const address = Object.fromEntries(
      Object.entries({
        street: c.street,
        buildingNumber: c.buildingNumber,
        plotIdentification: c.additionalNumber,
        district: c.district,
        city: c.city,
        postalCode: c.postalCode,
        country: c.country ?? 'SA',
      }).filter(([, v]) => v),
    )
    // Only a Saudi VAT number may go in the VAT field (BR-KSA-44); a foreign tax
    // number is sent as another ID.
    const foreignVat = c.vatNumber && !SAUDI_VAT_RE.test(c.vatNumber) ? c.vatNumber : null
    buyer = {
      registrationName: c.name!,
      ...(c.vatNumber && !foreignVat
        ? { vatNumber: c.vatNumber }
        : c.idScheme && c.idValue
          ? { otherId: { scheme: c.idScheme as BuyerIdScheme, value: idChars(c.idValue) } }
          : { otherId: { scheme: 'OTH' as const, value: idChars(foreignVat ?? '') } }),
      address,
    }
  } else if (c?.name) {
    buyer = { registrationName: c.name }
  }

  const lines: ZatcaLineInput[] = m.items.map((it) => ({
    name: it.description,
    quantity: Number(it.qty),
    unitPrice: Number(it.unitPrice),
    ...(it.discountPerUnit && Number(it.discountPerUnit) > 0 ? { discountPerUnit: Number(it.discountPerUnit) } : {}),
    vatCategory: it.vatCategory,
    vatRate: Number(it.vatRate),
    ...(it.exemptionCode ? { exemptionReasonCode: it.exemptionCode } : {}),
    ...(it.exemptionReason ? { exemptionReason: it.exemptionReason } : {}),
  }))

  const totals = computeZatcaTotals(lines)
  if (
    totals.taxExclusive.toFixed(2) !== money(m.invoice.subtotal) ||
    totals.vatTotal.toFixed(2) !== money(m.invoice.vatAmount) ||
    totals.taxInclusive.toFixed(2) !== money(m.invoice.total)
  ) {
    throw new InvoiceMappingError(checkSavedTotals(m.invoice, m.items).kind === 'vat-rounding' ? 'INVOICE_TOTALS_MISMATCH' : 'LINE_TOTALS_MISMATCH')
  }

  const today = riyadhDateTime(m.now)
  const { date, time } = (subtype === 'simplified' && m.firstIssued) || today
  // The e-invoice is issued now. An earlier date on the invoice is when the goods or service were supplied.
  const dated = m.invoice.issueDate && !m.note ? riyadhDateTime(m.invoice.issueDate).date : date
  const supplyDate = m.invoice.supplyDate || (dated < date ? dated : subtype === 'standard' ? date : null)
  const input: ZatcaInvoiceInput = {
    kind: m.note?.kind ?? 'invoice',
    subtype,
    id: documentNumber(m.invoice.seqNumber, m.note?.kind),
    uuid: m.uuid,
    issueDate: date,
    issueTime: time,
    icv: m.chain.icv,
    pih: m.chain.pih,
    seller: {
      registrationName: s.name!,
      vatNumber: m.env === 'sandbox' ? ZATCA_SANDBOX_VAT : s.vatNumber!,
      otherId: { scheme: 'CRN', value: s.crNumber! },
      address: {
        street: s.street!,
        buildingNumber: s.buildingNumber!,
        ...(s.additionalNumber ? { plotIdentification: s.additionalNumber } : {}),
        district: s.district!,
        city: s.city!,
        postalCode: s.postalCode!,
        country: 'SA',
      },
    },
    ...(buyer ? { buyer } : {}),
    ...(supplyDate ? { supplyDate } : {}),
    paymentMeansCode: subtype === 'standard' ? '42' : '10',
    ...(m.invoice.notes?.trim() ? { note: m.invoice.notes.trim().slice(0, 1000) } : {}),
    ...(m.note ? { billingReference: { invoiceId: m.note.originalNumber }, noteReason: m.note.reason.slice(0, 1000) } : {}),
    lines,
  }
  return { input, subtype, issueDateKsa: date, issueTimeKsa: time, parties: signedParties(m, input.seller.vatNumber) }
}
