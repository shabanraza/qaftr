import { describe, expect, it } from 'vitest'
import { connectedSince, heldForClearance, viewInvoice } from './invoice-view'
import type { ViewUnit } from './invoice-view'

const day = (d: number) => new Date(Date.UTC(2026, 11, d))
const unit = (id: string, env: ViewUnit['env'], over: Partial<ViewUnit> = {}): ViewUnit => ({ id, env, status: 'active', createdAt: day(10), ...over })
const units = [unit('test', 'sandbox'), unit('live', 'production', { createdAt: day(20) })]
type Row = Parameters<typeof viewInvoice>[0]
const row = (over: Partial<Row>) =>
  ({
    egsUnitId: null, zatcaStatus: 'cleared', status: 'unpaid', createdAt: day(21), issueDate: day(1), issueDateKsa: '2026-12-22', issueTimeKsa: '10:00:00',
    qrPayload: 'QR', clearedXmlKey: 'k', clearedXmlPending: null, icv: 4, zatcaSubtype: 'standard', zatcaLastError: null, zatcaParties: { seller: { vatNumber: '399999999900003' }, buyer: null }, ...over,
  }) as unknown as Row

describe('viewInvoice', () => {
  it('keeps test results away from what the customer sees', () => {
    expect(viewInvoice(row({ egsUnitId: 'test' }), units, 'sandbox')).toMatchObject({ zatcaTest: true, zatcaParties: null, qrPayload: null, documentDate: day(1), zatcaStatus: 'cleared' })
  })
  it('shows a document sent to ZATCA as signed, with its own date', () => {
    const v = viewInvoice(row({ egsUnitId: 'live' }), units, 'production')
    expect(v).toMatchObject({ zatcaTest: false, qrPayload: 'QR', issueDate: day(1), documentDate: new Date('2026-12-22T07:00:00Z') })
    expect(v.zatcaParties?.seller.vatNumber).toBe('399999999900003')
  })
  it('treats an invoice tested before going live as never sent', () => {
    expect(viewInvoice(row({ egsUnitId: 'test' }), units, 'production')).toMatchObject({ zatcaTest: false, zatcaStatus: 'not_required', icv: null, qrPayload: null })
  })
  it('gives both dates when the e-invoice is dated another day than the user chose', () => {
    expect(viewInvoice(row({ egsUnitId: 'live' }), units, 'production').enteredDate).toEqual(day(1))
    // 22:30 UTC is the next day in Riyadh: the same day as the e-invoice.
    expect(viewInvoice(row({ egsUnitId: 'live', issueDate: new Date('2026-12-21T22:30:00Z') }), units, 'production').enteredDate).toBeNull()
    expect(viewInvoice(row({ egsUnitId: 'test' }), units, 'sandbox').enteredDate).toBeNull()
  })
  it('marks what the server will not delete or correct', () => {
    expect(viewInvoice(row({ egsUnitId: 'test' }), units, 'production')).toMatchObject({ zatcaStatus: 'not_required', locked: true })
    expect(viewInvoice(row({ egsUnitId: 'live' }), units, 'production').locked).toBe(true)
    for (const zatcaStatus of ['not_required', 'draft', 'queued'] as const) expect(viewInvoice(row({ zatcaStatus, icv: null }), units, 'production').locked).toBe(false)
  })
  it('never carries the XML, and flags a stamped copy that is missing', () => {
    const v = viewInvoice(row({ egsUnitId: 'live', clearedXmlKey: null, clearedXmlPending: '<Invoice/>' }), units, 'production')
    expect('clearedXmlPending' in v).toBe(false)
    expect(v.clearedXmlMissing).toBe(false)
    expect(viewInvoice(row({ egsUnitId: 'live', clearedXmlKey: null }), units, 'production').clearedXmlMissing).toBe(true)
  })
  it('leaves an invoice of a business that never connected alone', () => {
    expect(viewInvoice(row({ zatcaStatus: 'not_required', icv: null }), [], 'production')).toMatchObject({ zatcaTest: false, documentDate: day(1) })
  })
})

describe('heldForClearance', () => {
  const live = [unit('live', 'production', { createdAt: day(20) })]
  const held = (zatcaStatus: string, over: object = {}, type: 'standard' | 'simplified' = 'standard', from: ViewUnit[] = live, env: Parameters<typeof heldForClearance>[3] = 'production') =>
    heldForClearance({ zatcaStatus, status: 'unpaid', createdAt: day(21), ...over } as Parameters<typeof heldForClearance>[0], type, from, env)

  it('holds every tax invoice of a connected business that ZATCA has not cleared', () => {
    for (const s of ['not_required', 'draft', 'queued', 'signed', 'pending_clearance', 'rejected']) {
      expect(held(s), s).toBe(true)
      expect(held(s, {}, 'simplified'), s).toBe(false)
    }
    for (const s of ['cleared', 'cleared_with_warnings', 'reported', 'reported_with_warnings']) expect(held(s), s).toBe(false)
  })
  it('leaves invoices from before the connection free, but not their drafts', () => {
    expect(held('not_required', { createdAt: day(19) })).toBe(false)
    expect(held('not_required', { createdAt: day(19), status: 'draft' })).toBe(true)
  })
  it('does nothing for a business that is not connected', () => {
    expect(held('not_required', {}, 'standard', [])).toBe(false)
    expect(connectedSince([unit('old', 'production', { status: 'revoked' })], 'production')).toBeNull()
  })
  it('never holds a real invoice for a test connection, nor when the feature is off', () => {
    for (const s of ['not_required', 'draft', 'queued', 'signed', 'pending_clearance', 'rejected']) {
      expect(held(s, {}, 'standard', [unit('t', 'sandbox')], 'sandbox'), s).toBe(false)
      expect(held(s, {}, 'standard', [unit('t', 'simulation')], 'simulation'), s).toBe(false)
      expect(held(s, {}, 'standard', live, null), s).toBe(false)
      expect(held(s, {}, 'standard', live, 'sandbox'), s).toBe(false)
    }
    expect(held('not_required', {}, 'standard', [unit('t', 'sandbox')])).toBe(false)
  })
})
