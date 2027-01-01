import { describe, expect, it, vi } from 'vitest'
import { fakeDb } from '#/test/fake-db'

const tables: Record<string, Array<Record<string, unknown>>> = {}
vi.mock('#/db', () => ({ db: fakeDb(tables) }))
vi.mock('#/lib/auth', () => ({ auth: {} }))
vi.mock('#/lib/zatca/xml-store', () => ({}))
const { businessRouter } = await import('./business')
const { invoicesRouter } = await import('./invoices')
const { quotesRouter } = await import('./quotes')

const ctx = { userId: 'u', request: new Request('http://localhost') }
const load = (plan: 'free' | 'pro', emailVerified = true) => {
  for (const k of Object.keys(tables)) delete tables[k]
  const doc = { ownerId: 'u', businessId: 'b', clientId: null, seqNumber: 1, status: 'unpaid', zatcaStatus: 'not_required', zatcaKind: null, issueDate: new Date(), dueDate: null }
  Object.assign(tables, {
    user: [{ id: 'u', emailVerified }],
    entitlements: [{ ownerId: 'u', plan, status: 'active' }],
    businesses: [{ id: 'b', ownerId: 'u', paymentReminders: false }],
    invoices: [{ id: 'i', ...doc }],
    quotes: [{ id: 'q', ...doc }],
  })
}
const turn = (on: boolean) => businessRouter.createCaller(ctx).setPaymentReminders({ on }).then((r) => r.on, (e: Error) => e.message)

describe('what only Pro gets', () => {
  it('turns payment reminders on for Pro with a confirmed address only, and off for anyone', async () => {
    load('free')
    expect(await turn(true)).toBe('PRO_REQUIRED')
    expect(tables.businesses![0]!.paymentReminders).toBe(false)
    expect(await turn(false)).toBe(false)
    load('pro', false)
    expect(await turn(true)).toBe('EMAIL_NOT_VERIFIED')
    load('pro')
    expect(await turn(true)).toBe(true)
  })

  it('leaves the Qaftr line out of saved documents for Pro only', async () => {
    for (const plan of ['free', 'pro'] as const) {
      load(plan)
      expect((await invoicesRouter.createCaller(ctx).get({ id: 'i' })).hideBranding).toBe(plan === 'pro')
      expect((await quotesRouter.createCaller(ctx).get({ id: 'q' })).hideBranding).toBe(plan === 'pro')
    }
  })
})
