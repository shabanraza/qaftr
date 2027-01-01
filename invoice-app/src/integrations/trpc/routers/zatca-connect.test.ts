import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '#/test/fake-db'

const tables: Record<string, Array<Record<string, unknown>>> = {}
const onboard = vi.hoisted(() => vi.fn(async () => { throw new Error('reached ZATCA') }))
vi.mock('#/db', () => ({ db: fakeDb(tables) }))
vi.mock('#/lib/auth', () => ({ auth: {} }))
vi.mock('#/lib/zatca/xml-store', () => ({}))
vi.mock('#/lib/zatca/credential-crypto', async (original) => ({ ...(await original<object>()), keyRingFromProcessEnv: () => ({}) }))
vi.mock('#/lib/zatca/onboarding', async (original) => ({ ...(await original<object>()), onboardEgs: onboard }))
const { zatcaRouter } = await import('./zatca')

const connect = (env: string, list: string) => {
  vi.stubEnv('ZATCA_ENV', env)
  vi.stubEnv('ZATCA_PRODUCTION_VAT_NUMBERS', list)
  Object.assign(tables, { businesses: [{ id: 'b', ownerId: 'u', vatNumber: '300000000000003' }], egs_units: [] })
  return zatcaRouter.createCaller({ userId: 'u', request: new Request('http://localhost') }).onboard({ industry: 'Retail', otp: '123456' }).catch((e: Error) => e.message)
}
afterEach(() => {
  vi.unstubAllEnvs()
  onboard.mockClear()
})

describe('connecting to ZATCA production', () => {
  it('is refused before ZATCA is called when the business is not listed', async () => {
    expect(await connect('production', '310000000000003')).toBe('ZATCA_NOT_OPEN')
    expect(onboard).not.toHaveBeenCalled()
  })

  it('goes ahead for a listed business, and for anyone in simulation', async () => {
    await connect('production', '300000000000003')
    await connect('simulation', '')
    expect(onboard).toHaveBeenCalledTimes(2)
  })
})
