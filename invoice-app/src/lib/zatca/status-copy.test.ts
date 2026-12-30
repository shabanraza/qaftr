import { describe, expect, it } from 'vitest'
import { awaitsClearance, refusalText, zatcaBadge } from './status-copy'

describe('ZATCA status on the invoice list', () => {
  it('says nothing about invoices that are not for ZATCA', () => {
    expect(zatcaBadge({ zatcaStatus: 'not_required' }, 'en')).toBeNull()
  })
  it('flags what needs attention', () => {
    expect(zatcaBadge({ zatcaStatus: 'rejected' }, 'en')).toEqual({ label: 'Rejected by ZATCA', tone: 'bad' })
    expect(zatcaBadge({ zatcaStatus: 'not_required', zatcaLastError: { codes: ['BUYER_NOT_READY'] } }, 'en')).toEqual({ label: 'Not sent to ZATCA', tone: 'bad' })
    expect(zatcaBadge({ zatcaStatus: 'reported' }, 'ar')).toEqual({ label: 'أُبلغت الهيئة', tone: 'good' })
  })
})

describe('awaitsClearance', () => {
  it('holds a tax invoice back until ZATCA clears it, and never a simplified one', () => {
    for (const zatcaStatus of ['queued', 'signed', 'pending_clearance', 'rejected']) {
      expect(awaitsClearance({ zatcaStatus }, 'standard')).toBe(true)
      expect(awaitsClearance({ zatcaStatus }, 'simplified')).toBe(false)
    }
    for (const zatcaStatus of ['not_required', 'cleared', 'cleared_with_warnings', 'reported']) expect(awaitsClearance({ zatcaStatus }, 'standard')).toBe(false)
  })
})

describe('refusalText', () => {
  it('says what to do, and otherwise repeats ZATCA', () => {
    expect(refusalText({ code: 'BR-KSA-44', message: 'x' }, 'en')).toMatch(/Customers page/)
    expect(refusalText({ code: 'BR-XX', message: 'ZATCA says' }, 'en')).toBe('ZATCA says')
    expect(refusalText({ code: 'BR-XX' }, 'en')).toBe('BR-XX')
  })
})
