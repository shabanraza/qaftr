import { describe, expect, it } from 'vitest'
import { matchesSearch } from './list-search'

describe('matchesSearch', () => {
  it('finds part of a number, name or amount, in any letter case', () => {
    expect(matchesSearch('inv-00', ['INV-007', 'Al Noor'])).toBe(true)
    expect(matchesSearch('noor', ['INV-007', 'Al Noor'])).toBe(true)
    expect(matchesSearch('zed', ['INV-007', 'Al Noor', null])).toBe(false)
  })
  it('needs every word, in any order and any field', () => {
    expect(matchesSearch('noor 007', ['INV-007', 'Al Noor'])).toBe(true)
    expect(matchesSearch('noor 008', ['INV-007', 'Al Noor'])).toBe(false)
  })
  it('accepts Arabic digits and common spelling variants', () => {
    expect(matchesSearch('٠٠٧', ['INV-007'])).toBe(true)
    expect(matchesSearch('احمد', ['أحمد للتجارة'])).toBe(true)
    expect(matchesSearch('مؤسسه', ['مؤسسة نجد'])).toBe(true)
  })
  it('finds an amount typed the way the list shows it', () => {
    for (const typed of ['1,150.00', '1150', '١٬١٥٠٫٠٠']) expect(matchesSearch(typed, ['1150.00'])).toBe(true)
  })
  it('matches everything when empty', () => {
    expect(matchesSearch('  ', ['x'])).toBe(true)
  })
})
