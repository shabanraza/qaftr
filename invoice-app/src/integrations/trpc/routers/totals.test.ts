import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '#/test/fake-db'

const tables: Record<string, Array<Record<string, unknown>>> = {}
const connected = vi.hoisted(() => ({ status: 'not_required' }))
vi.mock('#/db', () => ({ db: fakeDb(tables) }))
vi.mock('#/lib/auth', () => ({ auth: {} }))
vi.mock('#/lib/zatca/queue', () => ({ initialZatcaStatus: async () => connected.status }))
vi.mock('../invoice-seq', () => ({  retireInvoiceSeq: async () => {}, nextInvoiceSeq: async () => 7, isUniqueViolation: () => false }))
const { quotesRouter } = await import('./quotes')

const ctx = { userId: 'u', request: new Request('http://localhost') }
const load = (t: typeof tables) => {
  for (const k of Object.keys(tables)) delete tables[k]
  Object.assign(tables, t)
}
beforeEach(() => {
  connected.status = 'not_required'
})

describe('converting a quote', () => {
  const quote = (money: object, line: object) =>
    load({ quotes: [{ id: 'q', ownerId: 'u', businessId: 'b', clientId: null, seqNumber: 1, currency: 'SAR', notes: null, ...money }], quote_line_items: [{ id: 'l', quoteId: 'q', description: 'Bolts', sortOrder: 0, ...line }] })
  const convert = () => quotesRouter.createCaller(ctx).convertToInvoice({ id: 'q' })

  for (const status of ['not_required', 'queued']) {
    it(`keeps the accepted amounts when the price had more than two decimals (${status})`, async () => {
      connected.status = status
      quote({ subtotal: '125.00', vatAmount: '18.75', total: '143.75' }, { qty: '1000.000', unitPrice: '0.13', lineTotal: '125.00' })
      expect(await convert()).toMatchObject({ subtotal: '125.00', vatAmount: '18.75', total: '143.75' })
      expect(tables.line_items).toMatchObject([{ qty: '1000.000', unitPrice: '0.13', lineTotal: '125.00' }])
    })
  }

  it('corrects old VAT rounding by a halala only for a connected business', async () => {
    const old = [{ subtotal: '100.10', vatAmount: '15.01', total: '115.11' }, { qty: '1.000', unitPrice: '100.10', lineTotal: '100.10' }] as const
    quote(...old)
    expect(await convert()).toMatchObject({ vatAmount: '15.01', total: '115.11' })
    connected.status = 'queued'
    quote(...old)
    expect(await convert()).toMatchObject({ subtotal: '100.10', vatAmount: '15.02', total: '115.12' })
  })
})
