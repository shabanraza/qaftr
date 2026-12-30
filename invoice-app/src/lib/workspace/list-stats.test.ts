import { describe, expect, it } from 'vitest'
import { customerStats, invoiceStats, quoteStats } from './list-stats'

const now = new Date(2026, 11, 30)
const inv = (over = {}) => ({
  status: 'unpaid',
  issueDate: new Date(2026, 11, 2),
  total: '115.00',
  zatcaKind: null,
  zatcaStatus: 'not_required',
  zatcaTest: false,
  ...over,
})
const values = (stats: Array<{ label: string; value: string; hint?: string }>) => stats.map((s) => [s.label, s.value.replace(/[^\d.,]/g, ''), s.hint])

describe('invoice figures', () => {
  it('sums this month, what is owed, what is late and what is paid', () => {
    const s = invoiceStats(
      [inv(), inv({ status: 'overdue', total: '200.00', issueDate: new Date(2026, 10, 2) }), inv({ status: 'paid', total: '50.00' }), inv({ status: 'draft', total: '999.00' })],
      'en',
      now,
    )
    expect(values([s.month, s.unpaid, s.overdue, s.paid])).toEqual([
      ['This month', '165.00', '2 invoices'],
      ['Awaiting collection', '315.00', '2 unpaid'],
      ['Overdue', '200.00', '1 late'],
      ['Collected', '50.00', '1 paid'],
    ])
  })

  it('says one invoice, and uses Arabic-Indic digits in Arabic', () => {
    expect(invoiceStats([inv()], 'en', now).month.hint).toBe('1 invoice')
    const ar = invoiceStats([inv()], 'ar', now)
    expect(Object.values(ar).map((s) => s.value + s.hint).join()).not.toMatch(/[0-9]/)
  })
})

describe('quote figures', () => {
  it('leaves drafts out and counts each stage once', () => {
    const q = (status: string, total: string, issueDate = new Date(2026, 11, 2)) => ({ status, total, issueDate })
    expect(values(quoteStats([q('pending', '100.00'), q('accepted', '40.00'), q('converted', '10.00', new Date(2026, 10, 1)), q('draft', '999.00'), q('rejected', '7.00')], 'en', now))).toEqual([
      ['This month', '147.00', '3 quotes'],
      ['Awaiting reply', '100.00', '1 pending'],
      ['Accepted', '40.00', '1 accepted'],
      ['Converted to invoices', '10.00', '1 converted'],
    ])
  })
})

describe('customer figures', () => {
  it('counts who can get a B2B invoice, as the badge in the list does', () => {
    const ready = { name: 'A', vatNumber: '310000000000003', country: 'SA', street: 'King Fahd', buildingNumber: '1234', district: 'Olaya', city: 'Riyadh', postalCode: '12211' }
    expect(customerStats([ready, { name: 'B' }, { name: 'C' }], 'en').map((s) => [s.label, s.value])).toEqual([
      ['Customers', '3'],
      ['Ready for B2B invoices', '1'],
      ['B2B details missing', '2'],
    ])
  })
})
