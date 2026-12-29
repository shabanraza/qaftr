import { expect, it } from 'vitest'
import { formatQty } from './document-display'

it('writes counts and quantities in the same digits as the amounts beside them', () => {
  expect(formatQty('2.50', 'en')).toBe('2.5')
  expect(formatQty(1200, 'en')).toBe('1,200')
  expect(formatQty('2.50', 'ar')).toBe('٢٫٥')
  expect(formatQty(1200, 'ar')).toBe('١٬٢٠٠')
})
