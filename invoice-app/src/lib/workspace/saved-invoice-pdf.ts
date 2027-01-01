import { documentNumber, isNote } from '#/lib/zatca/document-kind'
import type { DocumentKind } from '#/lib/zatca/document-kind'
import type { InvoiceForPdf } from '#/lib/instant-invoice/invoice-pdf'
import type { SaudiInvoiceType } from '@zatca/shared'
import { formatPartyAddress, sellerAddress } from './invoice-editor'
import { savedInvoiceType } from './document-display'

type AddressParts = Parameters<typeof formatPartyAddress>[0]

type SavedInvoice = Omit<InvoiceForPdf, 'invoiceType' | 'zatcaQr' | 'documentKind' | 'referenceNumber' | 'reason' | 'bank' | 'business' | 'client'> & {
  business: (NonNullable<InvoiceForPdf['business']> & AddressParts & { bankName: string | null; iban: string | null }) | null
  client: (NonNullable<InvoiceForPdf['client']> & AddressParts) | null
  /** The e-invoice's own date, once it has one. */
  documentDate?: Date | string
  adjustmentReason?: string | null
  qrPayload?: string | null
  zatcaKind?: DocumentKind | null
  zatcaSubtype?: SaudiInvoiceType | null
  original?: { seqNumber: number; zatcaKind?: DocumentKind | null } | null
}

/** One saved invoice as printed: every page that downloads it gives the same PDF. */
export function savedInvoiceToPdf(invoice: SavedInvoice): InvoiceForPdf {
  const { business, client } = invoice
  return {
    invoiceType: savedInvoiceType(invoice),
    zatcaQr: invoice.qrPayload ?? null,
    ...(isNote(invoice.zatcaKind) && invoice.zatcaKind
      ? {
          documentKind: invoice.zatcaKind,
          reason: invoice.adjustmentReason ?? null,
          referenceNumber: invoice.original ? documentNumber(invoice.original.seqNumber, invoice.original.zatcaKind) : null,
        }
      : {}),
    seqNumber: invoice.seqNumber,
    issueDate: invoice.documentDate ?? invoice.issueDate,
    supplyDate: invoice.supplyDate ?? null,
    dueDate: invoice.dueDate ?? null,
    poNumber: invoice.poNumber ?? null,
    bank: business?.iban ? { name: business.bankName, iban: business.iban } : null,
    subtotal: invoice.subtotal,
    vatAmount: invoice.vatAmount,
    total: invoice.total,
    currency: invoice.currency,
    notes: invoice.notes,
    hideBranding: invoice.hideBranding,
    business: business && { ...business, address: sellerAddress(business) },
    client: client && { ...client, address: formatPartyAddress(client) },
    lineItems: invoice.lineItems.map(({ description, qty, unitPrice, lineTotal }) => ({ description, qty, unitPrice, lineTotal })),
  }
}
