import { afterEach, describe, expect, it, vi } from 'vitest'
import { savedQuoteHtml } from '#/lib/workspace/saved-quote-pdf'
import { savedInvoiceToPdf } from '#/lib/workspace/saved-invoice-pdf'
import { buildInvoiceHtml, openWhatsAppShare } from './invoice-pdf'

const base = {
  seqNumber: 1, issueDate: '2027-01-01T09:00:00Z', subtotal: '100.00', vatAmount: '15.00', total: '115.00', currency: 'SAR', notes: null,
  business: null, client: null, lineItems: [{ description: 'x', qty: '1', unitPrice: '100.00', lineTotal: '100.00' }],
}
const QAFTR = /qaftr|قافتر/i
afterEach(() => vi.restoreAllMocks())

describe('the Qaftr line on documents', () => {
  for (const lang of ['ar', 'en'] as const) {
    it(`is on a Free document and gone on a Pro one (${lang})`, async () => {
      const html = (hideBranding: boolean) => buildInvoiceHtml(savedInvoiceToPdf({ ...base, hideBranding }), lang, { includeQr: false, forPdf: true })
      expect(await html(false)).toMatch(QAFTR)
      expect(await html(true)).not.toMatch(QAFTR)

      const quote = (hideBranding: boolean) => savedQuoteHtml({ ...base, validUntil: null, hideBranding }, lang)
      expect(quote(false)).toMatch(QAFTR)
      expect(quote(true)).not.toMatch(QAFTR)
    })

    it(`is left out of a Pro WhatsApp message (${lang})`, () => {
      const open = vi.spyOn(window, 'open').mockReturnValue(null)
      const text = (hideBranding: boolean) => {
        openWhatsAppShare({ ...base, hideBranding }, lang)
        return decodeURIComponent(String(open.mock.lastCall?.[0]))
      }
      expect(text(false)).toMatch(QAFTR)
      expect(text(true)).not.toMatch(QAFTR)
      expect(text(true)).toContain('INV-001')
    })
  }
})
