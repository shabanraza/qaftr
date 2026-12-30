import { describe, expect, it } from 'vitest'
import { savedQuoteHtml } from './saved-quote-pdf'

const none = { street: null, buildingNumber: null, additionalNumber: null, district: null, city: null, postalCode: null }
const quote = {
  seqNumber: 7,
  // 1 January in Riyadh, still 31 December in UTC.
  issueDate: '2026-12-31T21:30:00.000Z',
  validUntil: '2027-01-14T21:30:00.000Z',
  // Saved with an older rounding: 15% of 100.10 is 15.02 today.
  subtotal: '100.10',
  vatAmount: '15.01',
  total: '115.11',
  notes: 'Delivery within 5 days',
  business: { ...none, nameAr: 'مؤسسة نجد', nameEn: 'Najd Est.', vatNumber: '300000000000003', address: null, street: 'Olaya St', city: 'Riyadh' },
  client: { ...none, name: 'Horizon <Trading>', vatNumber: '310000000000003', city: 'Jeddah' },
  lineItems: [
    { description: 'Installation', qty: '1.000', unitPrice: '100.10', lineTotal: '100.10' },
    { description: 'Free delivery', qty: '1.000', unitPrice: '0.00', lineTotal: '0.00' },
  ],
}

function read(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('style').forEach((el) => el.remove())
  return doc.body.textContent!.replace(/\s+/g, ' ')
}

describe('savedQuoteHtml', () => {
  it('prints the saved quote in English', () => {
    const text = read(savedQuoteHtml(quote, 'en'))
    for (const part of ['Quotation', 'QTE-007', 'Najd Est.', '300000000000003', 'Olaya St', 'Horizon <Trading>', '310000000000003', 'Jeddah', 'Delivery within 5 days'])
      expect(text).toContain(part)
  })

  it('prints the saved amounts and every line, not a new calculation', () => {
    const text = read(savedQuoteHtml(quote, 'en'))
    expect(text).toContain('15.01')
    expect(text).toContain('115.11')
    expect(text).not.toContain('115.12')
    expect(text).toContain('Free delivery')
  })

  it('uses the Riyadh day', () => {
    const text = read(savedQuoteHtml(quote, 'en'))
    expect(text).toMatch(/0?1[ /](Jan\w*|01)[ /]2027/)
    expect(text).toMatch(/15[ /](Jan\w*|01)[ /]2027/)
    expect(text).not.toContain('2026')
  })

  it('prints Arabic names and title in Arabic', () => {
    const text = read(savedQuoteHtml(quote, 'ar'))
    expect(text).toContain('عرض سعر')
    expect(text).toContain('مؤسسة نجد')
    expect(text).not.toContain('Najd Est.')
  })

  it('leaves out the customer, expiry and notes a quote does not have', () => {
    const html = savedQuoteHtml({ ...quote, client: null, validUntil: null, notes: null }, 'en')
    expect(html.match(/class="party"/g)).toHaveLength(1)
    expect(read(html)).not.toContain('Valid until')
  })

  // The PDF ends at the last marked block: anything below it would be cut off.
  it('marks the notes and the footer, so they are not cut off the PDF', () => {
    const doc = new DOMParser().parseFromString(savedQuoteHtml(quote, 'en'), 'text/html')
    const blocks = [...doc.querySelectorAll('[data-block]')]
    expect(blocks.some((el) => el.textContent!.includes('Delivery within 5 days'))).toBe(true)
    expect(doc.body.lastElementChild!.hasAttribute('data-block')).toBe(true)
  })
})
