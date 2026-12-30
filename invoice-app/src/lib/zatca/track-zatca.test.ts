import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CLIENT_ERROR_CODES } from '#/integrations/trpc/errors'
import { ERROR_CODES, trackConnection, trackSend } from './track-zatca'

type W = typeof window & { gtag?: (...args: unknown[]) => void; __qaftrAnalytics?: boolean }
const w = window as W
const gtag = vi.fn()
const events = () => gtag.mock.calls.map(([, name, { region: _, lang: __, ...params }]) => [name, params])
const fail = (message: string) => () => Promise.reject(new Error(message))

beforeEach(() => {
  gtag.mockClear()
  w.gtag = gtag
  w.__qaftrAnalytics = true
  localStorage.setItem('qaftr:analytics-consent', 'granted')
})
afterEach(() => {
  delete w.gtag
  delete w.__qaftrAnalytics
  localStorage.clear()
})

const doc = { env: 'production', type: 'standard', kind: 'invoice', trigger: 'automatic' } as const

it.each([
  ['cleared', 'cleared'],
  ['cleared_with_warnings', 'cleared_with_warnings'],
  ['reported', 'reported'],
  ['reported_with_warnings', 'reported_with_warnings'],
  ['rejected', 'refused'],
  ['signed', 'unavailable'],
  ['pending_clearance', 'unavailable'],
])('an invoice ZATCA answered with %s', async (status, result) => {
  expect(await trackSend(doc, async () => ({ status, icv: 7 }))).toEqual({ status, icv: 7 })
  expect(events()).toEqual([['zatca_send_result', { environment: 'production', invoice_type: 'full', document: 'invoice', trigger: 'automatic', result }]])
})

it('an invoice that never left, with a code from the fixed list', async () => {
  await expect(trackSend({ ...doc, type: 'simplified', kind: 'credit-note', trigger: 'manual' }, fail('BUYER_NOT_READY'))).rejects.toThrow('BUYER_NOT_READY')
  await expect(trackSend(doc, fail('Noor Trading 300000000000003'))).rejects.toThrow()
  expect(events()).toEqual([
    ['zatca_send_result', { environment: 'production', invoice_type: 'simplified', document: 'credit_note', trigger: 'manual', result: 'not_sent', error_code: 'BUYER_NOT_READY' }],
    ['zatca_send_result', { environment: 'production', invoice_type: 'full', document: 'invoice', trigger: 'automatic', result: 'not_sent', error_code: 'OTHER' }],
  ])
})

it('the plan limit is its own event, not a failed send', async () => {
  await expect(trackSend(doc, fail('ZATCA_FREE_LIMIT'))).rejects.toThrow()
  expect(events()).toEqual([])
})

it('connecting: started, then connected or failed', async () => {
  await trackConnection('simulation', 'connect', async () => ({}))
  await expect(trackConnection('simulation', 'renew', fail('OTP_REJECTED'))).rejects.toThrow('OTP_REJECTED')
  expect(events()).toEqual([
    ['zatca_connect_start', { environment: 'simulation', mode: 'connect' }],
    ['zatca_connect_success', { environment: 'simulation', mode: 'connect' }],
    ['zatca_connect_start', { environment: 'simulation', mode: 'renew' }],
    ['zatca_connect_failed', { environment: 'simulation', mode: 'renew', error_code: 'OTP_REJECTED' }],
  ])
})

it('nothing is sent when analytics is off', async () => {
  delete w.__qaftrAnalytics
  await trackSend(doc, async () => ({ status: 'cleared' }))
  expect(gtag).not.toHaveBeenCalled()
})

it.each([null, 'denied'])('nothing is sent when the choice on cookies is %s', async (choice) => {
  if (choice) localStorage.setItem('qaftr:analytics-consent', choice)
  else localStorage.removeItem('qaftr:analytics-consent')
  await trackSend(doc, async () => ({ status: 'cleared' }))
  await trackConnection('production', 'connect', async () => ({}))
  expect(gtag).not.toHaveBeenCalled()
})

it('the fixed list has only codes the server may send', () => {
  expect(ERROR_CODES.filter((code) => !CLIENT_ERROR_CODES.has(code) && code !== 'INTERNAL_ERROR')).toEqual([])
})
