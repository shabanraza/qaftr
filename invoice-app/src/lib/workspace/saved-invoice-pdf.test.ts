import { describe, expect, it } from 'vitest'
import { savedInvoiceToPdf } from './saved-invoice-pdf'

const base = {
  seqNumber: 2,
  issueDate: '2026-12-10T09:00:00Z',
  subtotal: '100.00',
  vatAmount: '15.00',
  total: '115.00',
  currency: 'SAR',
  notes: null,
  qrPayload: 'QR',
  zatcaKind: null,
  zatcaSubtype: null,
  original: null,
  business: null,
  client: null,
  lineItems: [{ id: 'l1', description: 'Desk', qty: '1', unitPrice: '100.00', lineTotal: '100.00', sortOrder: 0 }],
}
type Input = Parameters<typeof savedInvoiceToPdf>[0]
const pdf = (over: object = {}) => savedInvoiceToPdf({ ...base, ...over } as unknown as Input)

describe('savedInvoiceToPdf', () => {
  it('prints a tax invoice for a customer with a VAT number', () => {
    expect(pdf({ client: { name: 'Co', vatNumber: '310122393500003' } }).invoiceType).toBe('standard')
  })
  it('prints a simplified invoice for a walk-in sale', () => {
    expect(pdf().invoiceType).toBe('simplified')
  })
  it('keeps the saved QR code and only the printed line fields', () => {
    expect(pdf().zatcaQr).toBe('QR')
    expect(pdf().lineItems).toEqual([{ description: 'Desk', qty: '1', unitPrice: '100.00', lineTotal: '100.00' }])
  })
  it('prints the e-invoice’s own date once it has one', () => {
    expect(pdf({ documentDate: '2026-12-22T07:00:00Z' }).issueDate).toBe('2026-12-22T07:00:00Z')
    expect(pdf().issueDate).toBe('2026-12-10T09:00:00Z')
  })
  it('names the original invoice on a credit note', () => {
    expect(pdf({ zatcaKind: 'credit-note', original: { seqNumber: 1, zatcaKind: 'invoice' } })).toMatchObject({ documentKind: 'credit-note', referenceNumber: 'INV-001' })
  })
  it('prints the address, registration number and buyer ID kept in separate fields', () => {
    const address = { street: 'King Fahd', buildingNumber: '1234', district: 'Olaya', city: 'Riyadh', postalCode: '12211' }
    const result = pdf({
      business: { nameAr: 'م', nameEn: null, vatNumber: '3', crNumber: '1010010000', address: 'old address', ...address, bankName: 'Bank', iban: 'SA0380000000608010167519' },
      client: { name: 'Co', vatNumber: null, idScheme: 'CRN', idValue: '4030000001', ...address, city: 'Jeddah' },
      dueDate: '2027-01-10T00:00:00Z',
      poNumber: 'PO-1',
    })
    expect(result.business).toMatchObject({ address: '1234 King Fahd, Olaya, Riyadh 12211', crNumber: '1010010000' })
    expect(result.client).toMatchObject({ address: '1234 King Fahd, Olaya, Jeddah 12211', idScheme: 'CRN', idValue: '4030000001' })
    expect(result).toMatchObject({ dueDate: '2027-01-10T00:00:00Z', poNumber: 'PO-1', bank: { name: 'Bank', iban: 'SA0380000000608010167519' } })
  })
  it('keeps an older one-line seller address', () => {
    expect(pdf({ business: { nameAr: 'م', nameEn: null, vatNumber: null, address: 'Riyadh, Olaya' } }).business?.address).toBe('Riyadh, Olaya')
  })
  it('prints the reason on a credit note', () => {
    expect(pdf({ zatcaKind: 'credit-note', adjustmentReason: 'Returned' }).reason).toBe('Returned')
  })
})
