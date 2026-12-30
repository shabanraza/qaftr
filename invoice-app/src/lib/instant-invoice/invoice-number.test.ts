import { describe, expect, it } from 'vitest'
import { numberForSavedInvoice, padInvoiceNumber, parseInvoiceNumber } from './invoice-number'

describe('invoice number', () => {
  it('reads what the visitor typed, in either digits', () => {
    expect(parseInvoiceNumber('001')).toBe(1)
    expect(parseInvoiceNumber('٢١٤')).toBe(214)
    expect(parseInvoiceNumber('')).toBeNull()
    expect(parseInvoiceNumber('000')).toBeNull()
  })

  it('pads to three digits, like the PDF', () => {
    expect(padInvoiceNumber(7)).toBe('007')
    expect(padInvoiceNumber(1234)).toBe('1234')
  })
})

describe('numberForSavedInvoice', () => {
  it('keeps the number on the PDF the customer already has', () => {
    expect(numberForSavedInvoice(1, 214)).toBe(214)
  })
  it('never goes back to a number the account may have used', () => {
    expect(numberForSavedInvoice(13, 4)).toBe(13)
    expect(numberForSavedInvoice(13, undefined)).toBe(13)
  })
})
