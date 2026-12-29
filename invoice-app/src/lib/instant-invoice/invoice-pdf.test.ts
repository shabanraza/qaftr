import { describe, expect, it } from 'vitest'
import QRCode from 'qrcode'
import { computeDraftTotals, createEmptyDraft } from '@zatca/shared'
import { buildInvoiceHtml, draftToPdfInvoice, pdfDocumentTitle } from './invoice-pdf'
import type { InvoiceForPdf } from './invoice-pdf'

const base: InvoiceForPdf = {
  seqNumber: 3,
  issueDate: '2026-11-09T10:00:00Z',
  subtotal: '100',
  vatAmount: '15',
  total: '115',
  currency: 'SAR',
  notes: null,
  business: { nameAr: 'مؤسسة', nameEn: null, vatNumber: '300000000000003', address: 'الرياض' },
  client: {
    name: 'شركة الأفق',
    vatNumber: '310123456700003',
    address: 'جدة، حي الروضة',
    email: null,
    phone: null,
  },
  lineItems: [{ description: 'x', qty: '1', unitPrice: '100', lineTotal: '100' }],
}

function docTitle(html: string) {
  return html.match(/<div class="doc-title">([^<]*)<\/div>/)?.[1]
}

describe('Saudi invoice PDF title by invoice type', () => {
  it('prints «فاتورة ضريبية» / "Tax Invoice" for a standard invoice', async () => {
    const ar = await buildInvoiceHtml({ ...base, invoiceType: 'standard' }, 'ar', { includeQr: false })
    const en = await buildInvoiceHtml({ ...base, invoiceType: 'standard' }, 'en', { includeQr: false })
    expect(docTitle(ar)).toBe('فاتورة ضريبية')
    expect(docTitle(en)).toBe('Tax Invoice')
    expect(ar).not.toContain('مبسطة')
    expect(en).not.toContain('Simplified')
  })

  it('prints the simplified title for simplified invoices and when the type is unknown (saved invoices)', async () => {
    const typed = await buildInvoiceHtml({ ...base, invoiceType: 'simplified' }, 'en', { includeQr: false })
    const legacy = await buildInvoiceHtml(base, 'ar', { includeQr: false })
    expect(docTitle(typed)).toBe('Simplified Tax Invoice')
    expect(docTitle(legacy)).toBe('فاتورة ضريبية مبسطة')
  })

  it('shows the buyer address on the invoice', async () => {
    const html = await buildInvoiceHtml({ ...base, invoiceType: 'standard' }, 'ar', { includeQr: false })
    expect(html).toContain('جدة، حي الروضة')
  })

  it('keeps the ZATCA QR on standard invoices (optional in Phase 1, allowed)', async () => {
    const html = await buildInvoiceHtml({ ...base, invoiceType: 'standard' }, 'en')
    expect(html).toContain('alt="ZATCA QR"')
  })

  it('prints the Phase 2 QR from the signed invoice once it has been sent to ZATCA', async () => {
    const html = await buildInvoiceHtml({ ...base, zatcaQr: 'AQZTZWxsZXICDzMwMDAwMDAwMDAwMDAwMw==' }, 'en')
    expect(html).toContain(await QRCode.toDataURL('AQZTZWxsZXICDzMwMDAwMDAwMDAwMDAwMw==', { margin: 1, width: 140 }))
    expect(html).not.toContain('Phase')
  })

  it('prints a credit note with its CN- number and the invoice it corrects', async () => {
    const html = await buildInvoiceHtml({ ...base, documentKind: 'credit-note', referenceNumber: 'INV-002' }, 'en', { includeQr: false })
    expect(html).toContain('Credit Note')
    expect(html).toContain('CN-003')
    expect(html).toContain('INV-002')
    expect(pdfDocumentTitle({ ...base, documentKind: 'credit-note' })).toBe('Credit Note CN-003')
  })

  it('names the PDF document after the type, in English for the metadata', () => {
    expect(pdfDocumentTitle({ ...base, invoiceType: 'standard' })).toBe('Tax Invoice INV-003')
    expect(pdfDocumentTitle(base)).toBe('Simplified Tax Invoice INV-003')
  })
})

describe('draftToPdfInvoice', () => {
  const lines = [{ id: '1', description: 'توريد', qty: '1', unitPrice: '100' }]

  it('carries the invoice type and buyer address', () => {
    const draft = {
      ...createEmptyDraft('standard'),
      sellerName: 'مؤسسة',
      sellerVat: '300000000000003',
      clientName: 'شركة',
      clientAddress: ' جدة ',
      clientVat: '310123456700003',
      lineItems: lines,
    }
    const invoice = draftToPdfInvoice(draft, computeDraftTotals(draft))
    expect(invoice.invoiceType).toBe('standard')
    expect(invoice.client?.address).toBe('جدة')
  })

  it('omits the buyer block on a simplified invoice without buyer details', () => {
    const draft = { ...createEmptyDraft('simplified'), sellerName: 'م', lineItems: lines }
    expect(draftToPdfInvoice(draft, computeDraftTotals(draft)).client).toBeNull()
  })
})

function cssRule(html: string, selector: string) {
  const at = html.indexOf(`${selector} {`)
  return at < 0 ? '' : html.slice(at, html.indexOf('}', at))
}

describe('Arabic invoice typography and currency', () => {
  it('shows «ر.س» in Arabic and SAR in English', async () => {
    const ar = await buildInvoiceHtml(base, 'ar', { includeQr: false })
    const en = await buildInvoiceHtml(base, 'en', { includeQr: false })
    const arBody = ar.slice(ar.indexOf('<body'))
    expect(arBody).toContain('ر.س')
    expect(arBody).not.toContain('SAR')
    expect(en).toContain('SAR')
    expect(en).not.toContain('ر.س')
  })

  it('does not letter-space or uppercase Arabic labels (breaks joined glyphs)', async () => {
    const ar = await buildInvoiceHtml(base, 'ar', { includeQr: false })
    for (const sel of ['.party-label', '.brand-sub']) {
      expect(cssRule(ar, sel)).not.toMatch(/letter-spacing:\s*[1-9]/)
      expect(cssRule(ar, sel)).not.toContain('uppercase')
    }
    const en = await buildInvoiceHtml(base, 'en', { includeQr: false })
    expect(cssRule(en, '.party-label')).toContain('uppercase')
  })
})

describe('supply date and per-line VAT', () => {
  const twoLines: InvoiceForPdf = {
    ...base,
    subtotal: '2081.00',
    vatAmount: '312.15',
    total: '2393.15',
    lineItems: [
      { description: 'a', qty: '2', unitPrice: '1000.50', lineTotal: '2001.00' },
      { description: 'b', qty: '1', unitPrice: '80', lineTotal: '80.00' },
    ],
  }

  it('prints the supply date when it differs from the issue date (both types)', async () => {
    for (const invoiceType of ['standard', 'simplified'] as const) {
      const en = await buildInvoiceHtml({ ...base, invoiceType, supplyDate: '2026-11-01' }, 'en', { includeQr: false })
      expect(en).toContain('Supply date')
      expect(en).toContain('01/11/2026')
    }
    const ar = await buildInvoiceHtml({ ...base, supplyDate: '2026-11-01' }, 'ar', { includeQr: false })
    expect(ar).toContain('تاريخ التوريد')
  })

  it('omits the supply date when unset or on the issue day', async () => {
    const none = await buildInvoiceHtml(base, 'en', { includeQr: false })
    const same = await buildInvoiceHtml({ ...base, supplyDate: '2026-11-09' }, 'en', { includeQr: false })
    expect(none).not.toContain('Supply date')
    expect(same).not.toContain('Supply date')
  })

  it('tax invoice lines show VAT rate, VAT amount and total incl. VAT', async () => {
    const html = await buildInvoiceHtml({ ...twoLines, invoiceType: 'standard' }, 'en', { includeQr: false })
    expect(html).toContain('VAT rate')
    expect(html).toContain('VAT amount')
    expect(html).toContain('Total incl. VAT')
    const vatCells = [...html.matchAll(/<td class="num line-vat">([^<]*)<\/td>/g)].map((m) => m[1])
    expect(vatCells).toEqual(['300.15', '12.00'])
    const inclCells = [...html.matchAll(/<td class="num bold line-incl">([^<]*)<\/td>/g)].map((m) => m[1])
    expect(inclCells).toEqual(['2,301.15', '92.00'])
    expect(html).toMatch(/<td class="num line-rate">15%<\/td>/)
  })

  it('Arabic tax invoice uses Arabic headers for per-line VAT', async () => {
    const html = await buildInvoiceHtml({ ...twoLines, invoiceType: 'standard' }, 'ar', { includeQr: false })
    expect(html).toContain('نسبة الضريبة')
    expect(html).toContain('مبلغ الضريبة')
    expect(html).toContain('الإجمالي شامل الضريبة')
  })

  it('keeps the simplified layout lean (no per-line VAT columns)', async () => {
    const html = await buildInvoiceHtml({ ...twoLines, invoiceType: 'simplified' }, 'en', { includeQr: false })
    expect(html).not.toContain('line-vat')
    expect(html).not.toContain('VAT rate')
  })

  it('carries the supply date from the draft', () => {
    const draft = { ...createEmptyDraft(), supplyDate: '2026-11-01' }
    const pdf = draftToPdfInvoice(draft, computeDraftTotals(draft), 1, new Date('2026-11-09T10:00:00Z'))
    expect(pdf.supplyDate).toBe('2026-11-01')
    const same = { ...draft, supplyDate: '2026-11-09' }
    expect(draftToPdfInvoice(same, computeDraftTotals(same), 1, new Date('2026-11-09T10:00:00Z')).supplyDate).toBeNull()
  })
})


/** Printed text only. */
const text = (html: string) => html.slice(html.indexOf('<body')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const print = async (over: Partial<InvoiceForPdf>, lang: 'ar' | 'en' = 'en') => text(await buildInvoiceHtml({ ...base, ...over }, lang, { includeQr: false }))

// ZATCA e-invoicing resolution, Annex 2 ("Visibility: Required"), and VAT Implementing Regulations Art. 53 and 54.
describe('fields ZATCA requires on the printed invoice', () => {
  it('prints every label in Arabic on the English invoice, and in English on the Arabic one', async () => {
    const over = {
      invoiceType: 'standard' as const,
      supplyDate: '2026-11-01',
      business: { ...base.business!, crNumber: '1010010000' },
    }
    const pairs = [
      ['فاتورة ضريبية', 'Tax Invoice'], ['رقم الفاتورة', 'Invoice no.'], ['تاريخ الإصدار', 'Issue date'], ['تاريخ التوريد', 'Supply date'],
      ['البائع', 'Seller'], ['المشتري', 'Buyer'], ['الرقم الضريبي', 'VAT number'], ['السجل التجاري', 'Commercial registration'],
      ['الوصف', 'Description'], ['الكمية', 'Qty'], ['سعر الوحدة', 'Unit price'], ['نسبة الضريبة', 'VAT rate'], ['مبلغ الضريبة', 'VAT amount'],
      ['الإجمالي غير شامل الضريبة', 'Total excl. VAT'], ['الإجمالي شامل الضريبة', 'Total incl. VAT'],
    ]
    const [en, ar] = [await print(over, 'en'), await print(over, 'ar')]
    for (const [arabic, english] of pairs) {
      for (const page of [en, ar]) {
        expect(page).toContain(arabic)
        expect(page).toContain(english)
      }
    }
  })

  it('prints the issue date and time in Riyadh, wherever the computer is', async () => {
    // 22:30 UTC on 9 Nov is already 01:30 on 10 Nov in Riyadh.
    const html = await print({ issueDate: '2026-11-09T22:30:00Z' })
    expect(html).toContain('10/11/2026')
    expect(html).toContain('01:30')
    expect(await print({ issueDate: '2026-11-09T22:30:00Z' }, 'ar')).toContain('١٠/١١/٢٠٢٦')
  })

  it('prints why a credit or debit note was issued', async () => {
    for (const documentKind of ['credit-note', 'debit-note'] as const) {
      const html = await print({ documentKind, referenceNumber: 'INV-002', reason: 'Returned <1> chair' })
      expect(html).toContain('Reason')
      expect(html).toContain('سبب الإصدار')
      expect(html).toContain('Returned &lt;1&gt; chair')
      expect(html).toContain('INV-002')
    }
  })

  it('prints the seller registration number, and the buyer ID when there is no VAT number', async () => {
    const html = await print({
      invoiceType: 'standard',
      business: { ...base.business!, crNumber: '1010010000' },
      client: { ...base.client!, vatNumber: null, idScheme: 'CRN', idValue: '4030000001' },
    })
    expect(html).toContain('1010010000')
    expect(html).toContain('4030000001')
  })

  it('shows simplified line totals including VAT', async () => {
    const html = await buildInvoiceHtml(base, 'en', { includeQr: false })
    expect([...html.matchAll(/line-incl">([^<]*)</g)].map((m) => m[1])).toEqual(['115.00'])
  })
})

describe('what customers expect on an invoice', () => {
  it('prints the due date, PO number, bank details and amount in words', async () => {
    const html = await print({
      dueDate: '2026-12-09T00:00:00Z',
      poNumber: 'PO-77',
      bank: { name: 'Al Rajhi Bank', iban: 'SA0380000000608010167519' },
    })
    expect(html).toContain('Due date')
    expect(html).toContain('09/12/2026')
    expect(html).toContain('PO-77')
    expect(html).toContain('Al Rajhi Bank')
    expect(html).toContain('SA03 8000 0000 6080 1016 7519')
    expect(html).toContain('فقط مئة وخمسة عشر ريالاً سعودياً لا غير')
    expect(html).toMatch(/one hundred (and )?fifteen/i)
  })

  it('leaves out what was not filled in', async () => {
    const html = await print({})
    for (const label of ['Due date', 'PO number', 'IBAN', 'Commercial registration', 'Reason']) expect(html).not.toContain(label)
  })

  it('does not ask for payment on a credit note', async () => {
    const html = await print({ documentKind: 'credit-note', bank: { name: null, iban: 'SA0380000000608010167519' }, dueDate: '2026-12-09T00:00:00Z' })
    expect(html).not.toContain('IBAN')
    expect(html).not.toContain('Due date')
  })

  it('keeps the footer to one short line and notes in their own direction', async () => {
    const html = await buildInvoiceHtml({ ...base, notes: 'Pay by transfer.' }, 'ar', { includeQr: false })
    expect(html).not.toContain('محاسبك')
    expect(html).not.toContain('accountant')
    expect(html).toMatch(/dir="auto"[^>]*>Pay by transfer\./)
  })
})
