// @vitest-environment node
import { PgDialect } from 'drizzle-orm/pg-core'
import type { SQL } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '#/test/fake-db'

const tables: Record<string, Array<Record<string, unknown>>> = {}
const execute = vi.fn(async (_query: SQL) => ({ rows: [{ fits: true }] }))
vi.mock('#/db', () => ({ db: { ...fakeDb(tables), execute } }))
vi.mock('#/lib/observability/server', () => ({ reportZatcaFailure: vi.fn() }))
const { issueStored } = await import('./issue-stored')
const { withinCredit } = await import('./egs-store')

const note = {
  id: 'n', businessId: 'b', clientId: null, egsUnitId: 'u', zatcaKind: 'credit-note', zatcaStatus: 'reported',
  issueDate: new Date('2026-12-01T09:00:00Z'), adjustmentReason: 'Returned', billingReferenceInvoiceId: 'i', total: '115.00',
}
const send = (over: object, env: 'simulation' | 'production') => issueStored('o', { ...note, ...over } as never, env)

beforeEach(() => {
  tables.businesses = [{ id: 'b', vatNumber: '300000000000003' }]
  tables.invoices = [{ id: 'i', zatcaSubtype: 'simplified', egsUnitId: 'u', total: '115.00' }]
  // Signed in simulation; no device that can sign, so nothing gets past this check.
  tables.egs_units = [{ id: 'u', env: 'simulation', activeCredentialId: null }]
})

describe('a credit or debit note made in a test environment', () => {
  it.each(['credit-note', 'debit-note'])('is never sent to ZATCA proper: %s', async (zatcaKind) => {
    await expect(send({ zatcaKind }, 'production')).rejects.toMatchObject({ message: 'INVOICE_NOT_NOTEABLE' })
  })

  it('is refused too when only its invoice was sent as a test', async () => {
    await expect(send({ egsUnitId: null, zatcaStatus: 'draft' }, 'production')).rejects.toMatchObject({ message: 'INVOICE_NOT_NOTEABLE' })
  })

  it('leaves invoices tested before going live free to be sent', async () => {
    await expect(send({ zatcaKind: 'invoice', billingReferenceInvoiceId: null }, 'production')).rejects.toMatchObject({ message: 'EGS_NOT_ONBOARDED' })
  })

  it('leaves a note in its own environment alone', async () => {
    await expect(send({ zatcaStatus: 'rejected' }, 'simulation')).rejects.toMatchObject({ message: 'EGS_NOT_ONBOARDED' })
  })
})

it('counts only credit notes of the same environment against an invoice', async () => {
  await withinCredit({ originalId: 'i', originalTotal: '115.00', noteTotal: '115.00', env: 'production' }, 'n')
  const query = new PgDialect().sqlToQuery(execute.mock.calls.at(-1)![0])
  expect(query.sql).toMatch(/JOIN egs_units u ON u\.id = n\.egs_unit_id/)
  expect(query.sql).toMatch(/u\.env = \$\d/)
  expect(query.params).toContain('production')
})
