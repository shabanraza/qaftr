import { describe, expect, it } from 'vitest'
import { amountChars, digitChars, isAmount, phoneChars } from './number-input'

describe('number input helpers', () => {
  it('keeps only digits, Arabic ones included', () => {
    expect(digitChars('3100a 00-00x')).toBe('31000000')
    expect(digitChars('٣١٠abc')).toBe('٣١٠')
  })

  it('keeps what an amount can contain, and the minus so it can be flagged', () => {
    expect(amountChars('SAR 1,500.50')).toBe('1,500.50')
    expect(amountChars('١٬٠٠٠٫٥٠ ر')).toBe('١٬٠٠٠٫٥٠')
    expect(amountChars('-5')).toBe('-5')
    expect(amountChars('abc')).toBe('')
  })

  it('keeps what a phone number can contain', () => {
    expect(phoneChars('+966 (5) 5-123 call')).toBe('+966 (5) 5-123 ')
  })

  it('accepts commas between thousands only, so "1,5" is not billed as 15', () => {
    for (const good of ['1,500', '1,500.50', '1,234,567', '1,50,000', '١٬٥٠٠']) expect(isAmount(good)).toBe(true)
    for (const bad of ['1,5', '10,50', '1,', '1.5,000', '1500,25']) expect(isAmount(bad)).toBe(false)
  })

  it('accepts zero as a price but not as a quantity', () => {
    expect(isAmount('0')).toBe(true)
    expect(isAmount('0', { aboveZero: true })).toBe(false)
    expect(isAmount('١٬٠٠٠٫٥٠')).toBe(true)
    for (const bad of ['', '1.2.3', '-5', 'abc']) expect(isAmount(bad)).toBe(false)
  })
})
