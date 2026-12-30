import { describe, expect, it } from 'vitest'
import { FREE_INVOICE_LIMIT } from '#/lib/billing/free-plan'
import { FREE_ZATCA_INVOICE_LIMIT, allowanceLeft, limitFor, zatcaAllowance } from './allowance'

const pro = { plan: 'pro', status: 'active' }

describe('free ZATCA allowance', () => {
  it('is three invoices a month, as for saved invoices', () => {
    expect(FREE_ZATCA_INVOICE_LIMIT).toBe(3)
    expect(FREE_ZATCA_INVOICE_LIMIT).toBe(FREE_INVOICE_LIMIT)
    expect(allowanceLeft(zatcaAllowance(undefined, 2))).toBe(true)
    expect(allowanceLeft(zatcaAllowance(undefined, 3))).toBe(false)
    expect(allowanceLeft(zatcaAllowance({ plan: 'pro', status: 'past_due' }, 3))).toBe(false)
  })

  it('does not limit Pro', () => {
    expect(allowanceLeft(zatcaAllowance(pro, 5000))).toBe(true)
    expect(limitFor({ entitlement: pro, kind: 'invoice', zatcaStatus: 'draft' })).toBeNull()
  })

  it('never blocks a correction: notes and refused invoices', () => {
    expect(limitFor({ entitlement: undefined, kind: 'invoice', zatcaStatus: 'not_required' })).toBe(3)
    expect(limitFor({ entitlement: undefined, kind: 'credit-note', zatcaStatus: 'draft' })).toBeNull()
    expect(limitFor({ entitlement: undefined, kind: 'debit-note', zatcaStatus: 'draft' })).toBeNull()
    expect(limitFor({ entitlement: undefined, kind: 'invoice', zatcaStatus: 'rejected' })).toBeNull()
  })
})
