import { documentNumber, isNote } from '#/lib/zatca/document-kind'
import type { DocumentKind } from '#/lib/zatca/document-kind'
import type { InvoiceForPdf } from '#/lib/instant-invoice/invoice-pdf'
import type { SaudiInvoiceType } from '@zatca/shared'
import { savedInvoiceType } from './document-display'

type SavedInvoice = Omit<InvoiceForPdf, 'invoiceType' | 'zatcaQr' | 'documentKind' | 'referenceNumber'> & {
  qrPayload?: string | null
  zatcaKind?: DocumentKind | null
  zatcaSubtype?: SaudiInvoiceType | null
  original?: { seqNumber: number; zatcaKind?: DocumentKind | null } | null
}

/** One saved invoice as printed: every page that downloads it gives the same PDF. */
export function savedInvoiceToPdf(invoice: SavedInvoice): InvoiceForPdf {
  return {
    invoiceType: savedInvoiceType(invoice),
    zatcaQr: invoice.qrPayload ?? null,
    ...(isNote(invoice.zatcaKind) && invoice.zatcaKind
      ? {
          documentKind: invoice.zatcaKind,
          referenceNumber: invoice.original ? documentNumber(invoice.original.seqNumber, invoice.original.zatcaKind) : null,
        }
      : {}),
    seqNumber: invoice.seqNumber,
    issueDate: invoice.issueDate,
    supplyDate: invoice.supplyDate ?? null,
    subtotal: invoice.subtotal,
    vatAmount: invoice.vatAmount,
    total: invoice.total,
    currency: invoice.currency,
    notes: invoice.notes,
    business: invoice.business,
    client: invoice.client,
    lineItems: invoice.lineItems.map(({ description, qty, unitPrice, lineTotal }) => ({ description, qty, unitPrice, lineTotal })),
  }
}
