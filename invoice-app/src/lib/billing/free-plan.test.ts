import { describe, expect, it } from 'vitest'
import { startOfCurrentMonth } from './free-plan'

describe('startOfCurrentMonth', () => {
  it('moves on at midnight of the first, also across a year', () => {
    const jan = new Date(2027, 0, 1)
    expect(startOfCurrentMonth(new Date(2026, 11, 31, 23, 59, 59))).toEqual(new Date(2026, 11, 1))
    expect(startOfCurrentMonth(jan)).toEqual(jan)
    expect(startOfCurrentMonth(new Date(2027, 0, 31, 12))).toEqual(jan)
  })
})
