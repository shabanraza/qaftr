import { describe, expect, it } from 'vitest'
import { formatDocDate, isAwaitingPayment, savedInvoiceType, whatsappMessage, whatsappUrl } from './document-display'

describe('formatDocDate', () => {
  it('writes the month in words so 12/10 is never misread', () => {
    expect(formatDocDate('2026-12-10T09:00:00Z', 'en')).toBe('10 Dec 2026')
  })
  it('uses the Gregorian calendar and Arabic digits in Arabic', () => {
    expect(formatDocDate('2026-12-10T09:00:00Z', 'ar')).toContain('٢٠٢٦')
  })
  it('uses the calendar day in Saudi Arabia', () => {
    expect(formatDocDate('2026-12-10T22:30:00Z', 'en')).toBe('11 Dec 2026')
  })
})

describe('savedInvoiceType', () => {
  it('is a tax invoice when the customer has a VAT number', () => {
    expect(savedInvoiceType({ zatcaSubtype: null, client: { name: 'Co', vatNumber: '310122393500003' } })).toBe('standard')
  })
  it('is simplified for walk-in sales and customers without one', () => {
    expect(savedInvoiceType({ zatcaSubtype: null, client: null })).toBe('simplified')
    expect(savedInvoiceType({ zatcaSubtype: null, client: { name: 'Co', vatNumber: null } })).toBe('simplified')
  })
  it('keeps the type already sent to ZATCA', () => {
    expect(savedInvoiceType({ zatcaSubtype: 'simplified', client: { name: 'Co', vatNumber: '310122393500003' } })).toBe('simplified')
  })
})

describe('whatsappUrl', () => {
  it.each(['0512345678', '512345678', '+966 51 234 5678', '00966512345678', '٠٥١٢٣٤٥٦٧٨'])('turns %s into an international number', (phone) => {
    expect(whatsappUrl(phone, 'hi')).toBe('https://wa.me/966512345678?text=hi')
  })
  it('keeps other countries as typed', () => {
    expect(whatsappUrl('+971501234567', 'hi')).toBe('https://wa.me/971501234567?text=hi')
  })
  it('lets the user pick a contact when there is no number', () => {
    expect(whatsappUrl(null, 'a b')).toBe('https://wa.me/?text=a%20b')
  })
})

describe('whatsappMessage', () => {
  it('reminds about an unpaid invoice without claiming an attachment', () => {
    const text = whatsappMessage({ lang: 'en', name: 'Al Rabie', number: 'INV-002', amount: '1,840.00 SAR', status: 'unpaid' })
    expect(text).toBe('Hi Al Rabie, a reminder that invoice INV-002 for 1,840.00 SAR is awaiting payment.')
    expect(text).not.toMatch(/attached/)
  })
  it('never asks a customer to pay a credit note or a draft', () => {
    const p = { lang: 'en', name: null, amount: '10.00 SAR', status: 'draft' } as const
    expect(whatsappMessage({ ...p, number: 'CN-004', zatcaKind: 'credit-note' })).toBe('Hello, here are the details of CN-004 for 10.00 SAR.')
    expect(whatsappMessage({ ...p, number: 'INV-005' })).toBe('Hello, here are the details of INV-005 for 10.00 SAR.')
    expect(isAwaitingPayment({ status: 'unpaid', zatcaKind: 'credit-note' })).toBe(false)
    expect(isAwaitingPayment({ status: 'draft' })).toBe(false)
    expect(isAwaitingPayment({ status: 'overdue', zatcaKind: 'invoice' })).toBe(true)
  })
  it('does not chase a paid invoice, and needs no customer name', () => {
    expect(whatsappMessage({ lang: 'en', name: null, number: 'INV-001', amount: '10.00 SAR', status: 'paid' })).toBe('Hello, invoice INV-001 for 10.00 SAR is paid. Thank you.')
  })
})
