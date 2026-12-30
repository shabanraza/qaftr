import { describe, expect, it } from 'vitest'
import { ZATCA_STATUS, refusalText, zatcaBadge, zatcaStatusCopy } from './status-copy'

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

describe('results from a test environment', () => {
  it('say so in every status and language, and are never shown as accepted by ZATCA', () => {
    for (const status of Object.keys(ZATCA_STATUS)) {
      const s = zatcaStatusCopy(status, true)
      expect(s.en).toMatch(/test environment/)
      expect(s.ar).toMatch(/بيئة الاختبار/)
      expect(s.short.en).toMatch(/^Test: /)
      expect(s.short.ar).toMatch(/^تجربة: /)
      expect(s.tone).not.toBe('good')
    }
    expect(zatcaBadge({ zatcaStatus: 'cleared', zatcaTest: true }, 'en')).toEqual({ label: 'Test: cleared', tone: 'info' })
    expect(zatcaBadge({ zatcaStatus: 'cleared' }, 'en')).toEqual({ label: 'Cleared', tone: 'good' })
  })
})

describe('invoices waiting for the user', () => {
  it('are on the list, with the reason when it is the free limit', () => {
    expect(zatcaBadge({ zatcaStatus: 'draft' }, 'en')).toEqual({ label: 'Not sent to ZATCA', tone: 'bad' })
    expect(zatcaBadge({ zatcaStatus: 'draft', zatcaLastError: { codes: ['ZATCA_FREE_LIMIT'] } }, 'en')).toEqual({ label: 'Not sent: free plan limit', tone: 'bad' })
  })
})

describe('refusalText', () => {
  it('says what to do, and otherwise repeats ZATCA', () => {
    expect(refusalText({ code: 'BR-KSA-44', message: 'x' }, 'en')).toMatch(/Customers page/)
    expect(refusalText({ code: 'BR-XX', message: 'ZATCA says' }, 'en')).toBe('ZATCA says')
    expect(refusalText({ code: 'BR-XX' }, 'en')).toBe('BR-XX')
  })
})
