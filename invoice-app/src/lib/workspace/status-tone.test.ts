import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { invoiceStatusTone } from './invoice-status'
import { quoteStatusTone } from './quote-status'
import { STATUS_TONE } from './status-tone'

describe('status colours', () => {
  it('means the same on invoices and quotes', () => {
    expect(invoiceStatusTone.paid).toBe(STATUS_TONE.good)
    expect(quoteStatusTone.accepted).toBe(STATUS_TONE.good)
    expect(invoiceStatusTone.unpaid).toBe(STATUS_TONE.waiting)
    expect(quoteStatusTone.pending).toBe(STATUS_TONE.waiting)
    expect(invoiceStatusTone.overdue).toBe(STATUS_TONE.bad)
    expect(quoteStatusTone.rejected).toBe(STATUS_TONE.bad)
    expect(invoiceStatusTone.draft).toBe(quoteStatusTone.draft)
  })

  it('uses green, orange and red with dark text on a light tint', () => {
    expect(STATUS_TONE.good).toMatch(/bg-green-50 text-green-800/)
    expect(STATUS_TONE.waiting).toMatch(/bg-orange-50 text-orange-800/)
    expect(STATUS_TONE.bad).toMatch(/bg-red-50 text-red-800/)
  })
})

describe('workspace palette', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf-8')
  it('hovers and selects in a tint of the brand green, not cream', () => {
    const block = /body:has\(\.qaftr-workspace\),\s*body:has\(\.qaftr-workspace\) \.qaftr-marketing \{([^}]*)\}/.exec(css)?.[1]
    expect(block).toMatch(/--accent: color-mix\(in oklab, var\(--qaftr-green\) 9%, white\)/)
  })
})
