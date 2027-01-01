import { buildQuotationHtml } from '#/lib/documents/document-html'
import { downloadBlob, htmlToPdfBlob } from '#/lib/invoice/pdf-render'
import type { MarketingLang } from '#/lib/marketing/lang'
import { todayInSaudi } from '#/lib/sa/format'
import { formatPartyAddress, sellerAddress } from './invoice-editor'

interface SavedQuote {
  seqNumber: number
  issueDate: Date | string
  validUntil: Date | string | null
  subtotal: string
  vatAmount: string
  total: string
  notes: string | null
  /** Pro: no Qaftr line. */
  hideBranding?: boolean
  business: (Parameters<typeof sellerAddress>[0] & { nameAr: string; nameEn: string | null; vatNumber: string | null }) | null
  client: (Parameters<typeof formatPartyAddress>[0] & { name: string; vatNumber: string | null }) | null
  lineItems: { description: string; qty: string; unitPrice: string; lineTotal: string }[]
}

export const quoteNumber = (seqNumber: number) => `QTE-${String(seqNumber).padStart(3, '0')}`

/** A saved quote on the layout of the free quotation tool, with the amounts as saved. */
export function savedQuoteHtml(quote: SavedQuote, lang: MarketingLang): string {
  const { business, client } = quote
  return buildQuotationHtml(
    {
      outputLang: lang,
      number: quoteNumber(quote.seqNumber),
      date: todayInSaudi(new Date(quote.issueDate)),
      validUntil: quote.validUntil ? todayInSaudi(new Date(quote.validUntil)) : '',
      seller: {
        name: (lang === 'en' && business?.nameEn) || business?.nameAr || '',
        address: (business && sellerAddress(business)) || '',
        vatNumber: business?.vatNumber ?? '',
      },
      buyer: {
        name: client?.name ?? '',
        address: (client && formatPartyAddress(client)) || '',
        vatNumber: client?.vatNumber ?? '',
      },
      lines: quote.lineItems,
      terms: quote.notes ?? '',
    },
    { forPdf: true, saved: quote, hideBranding: quote.hideBranding },
  )
}

export async function downloadQuotePdf(quote: SavedQuote, lang: MarketingLang): Promise<void> {
  const number = quoteNumber(quote.seqNumber)
  const blob = await htmlToPdfBlob(savedQuoteHtml(quote, lang), { title: `Quotation ${number}`, splitRows: true })
  downloadBlob(blob, `${quote.hideBranding ? '' : 'qaftr-'}quote-${number}.pdf`)
}
