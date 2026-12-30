import { afterEach, expect, it, vi } from 'vitest'
import { fakeDb } from '#/test/fake-db'

const tables: Record<string, Array<Record<string, unknown>>> = {}
vi.mock('#/db', () => ({ db: fakeDb(tables) }))
const { egsUnits } = await import('#/db/schema')
const { initialZatcaStatus } = await import('./queue')
afterEach(() => vi.unstubAllEnvs())

// Decided by the owner on 2026-12-30.
it('automatic sending is on for a newly connected business', async () => {
  vi.stubEnv('ZATCA_ENV', 'production')
  expect(egsUnits.autoSend.default).toBe(true)
  tables.egs_units = [{ autoSend: egsUnits.autoSend.default }]
  expect(await initialZatcaStatus('b', 'unpaid')).toBe('queued')
  expect(await initialZatcaStatus('b', 'draft')).toBe('not_required')
  tables.egs_units = [{ autoSend: false }]
  expect(await initialZatcaStatus('b', 'unpaid')).toBe('draft')
})
