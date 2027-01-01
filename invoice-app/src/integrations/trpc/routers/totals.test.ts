import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '#/test/fake-db'

const tables: Record<string, Array<Record<string, unknown>>> = {}
const connected = vi.hoisted(() => ({ status: 'not_required' }))
vi.mock('#/db', () => ({ db: fakeDb(tables) }))
vi.mock('#/lib/auth', () => ({ auth: {} }))
vi.mock('#/lib/zatca/queue', () => ({ initialZatcaStatus: async () => connected.status }))
vi.mock('#/lib/zatca/xml-store', () => ({}))
vi.mock('../invoice-seq', () => ({  retireInvoiceSeq: async () => {}, nextInvoiceSeq: async () => 7, isUniqueViolation: () => false }))
const { quotesRouter } = await import('./quotes')
const { invoicesRouter } = await import('./invoices')
const { instantInvoiceRouter } = await import('./instant-invoice')
const { zatcaRouter } = await import('./zatca')
const { sanitizeClientMessage } = await import('../errors')

const ctx = { userId: 'u', request: new Request('http://localhost') }
const load = (t: typeof tables) => {
  for (const k of Object.keys(tables)) delete tables[k]
  Object.assign(tables, t)
}
beforeEach(() => {
  vi.unstubAllEnvs()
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

  it('corrects old VAT rounding by a halala only for a business connected to production', async () => {
    const old = [{ subtotal: '100.10', vatAmount: '15.01', total: '115.11' }, { qty: '1.000', unitPrice: '100.10', lineTotal: '100.10' }] as const
    quote(...old)
    expect(await convert()).toMatchObject({ vatAmount: '15.01', total: '115.11' })
    for (const status of ['queued', 'draft']) {
      connected.status = status
      for (const env of ['sandbox', 'simulation']) {
        vi.stubEnv('ZATCA_ENV', env)
        quote(...old)
        expect(await convert(), env).toMatchObject({ vatAmount: '15.01', total: '115.11' })
      }
    }
    vi.stubEnv('ZATCA_ENV', 'production')
    quote(...old)
    expect(await convert()).toMatchObject({ subtotal: '100.10', vatAmount: '15.02', total: '115.12' })
  })
})

describe('the free plan limit when a quote becomes an invoice', () => {
  const convert = (saved: number, entitlements: Array<Record<string, unknown>> = []) => {
    load({
      quotes: [{ id: 'q', ownerId: 'u', businessId: 'b', clientId: null, seqNumber: 1, currency: 'SAR', notes: null, subtotal: '100.00', vatAmount: '15.00', total: '115.00' }],
      quote_line_items: [{ id: 'l', quoteId: 'q', description: 'Bolts', sortOrder: 0, qty: '1.000', unitPrice: '100.00', lineTotal: '100.00' }],
      entitlements,
      invoices: [{ id: 'i', ownerId: 'u', count: saved }],
    })
    return quotesRouter.createCaller(ctx).convertToInvoice({ id: 'q' }).then(() => 'OK', (e: Error) => e.message)
  }

  it('stops a fourth invoice on Free, and never on Pro', async () => {
    expect(await convert(2)).toBe('OK')
    expect(await convert(3)).toBe('FREE_INVOICE_LIMIT')
    expect(tables.invoices).toHaveLength(1)
    expect(await convert(3, [{ ownerId: 'u', plan: 'pro', status: 'active' }])).toBe('OK')
    expect(await convert(3, [{ ownerId: 'u', plan: 'pro', status: 'expired' }])).toBe('FREE_INVOICE_LIMIT')
  })
})

describe('correcting the total of a saved invoice', () => {
  const run = (over: object = {}, line: object = {}) => {
    load({
      invoices: [{ id: 'i', ownerId: 'u', status: 'unpaid', zatcaStatus: 'draft', icv: null, zatcaKind: null, subtotal: '100.10', vatAmount: '15.01', total: '115.11', ...over }],
      line_items: [{ id: 'l', invoiceId: 'i', description: 'x', qty: '1.000', unitPrice: '100.10', lineTotal: '100.10', sortOrder: 0, ...line }],
    })
    return invoicesRouter.createCaller(ctx).recalculate({ id: 'i' }).then(
      () => 'OK',
      (e: Error) => e.message,
    )
  }
  it('corrects old VAT rounding', async () => {
    expect(await run()).toBe('OK')
    expect(tables.invoices).toMatchObject([{ subtotal: '100.10', vatAmount: '15.02', total: '115.12' }])
  })
  it('refuses when the line totals would change', async () => {
    expect(await run({ subtotal: '125.00', vatAmount: '18.75', total: '143.75' }, { qty: '1000.000', unitPrice: '0.13', lineTotal: '125.00' })).toBe('LINE_TOTALS_MISMATCH')
    expect(tables.invoices).toMatchObject([{ total: '143.75' }])
  })
  it('refuses a paid, a signed and a refused invoice', async () => {
    expect(await run({ status: 'paid' })).toBe('INVOICE_LOCKED')
    expect(await run({ zatcaStatus: 'signed', icv: 3 })).toBe('INVOICE_LOCKED')
    expect(await run({ zatcaStatus: 'rejected', icv: 3 })).toBe('INVOICE_LOCKED')
    expect(tables.invoices).toMatchObject([{ total: '115.11' }])
  })
})

describe('a price with more than two decimals', () => {
  const line = { description: 'Bolts', qty: '1000', lineTotal: '125.00' }
  const money = { subtotal: '125.00', vatAmount: '18.75', total: '143.75' }
  const day = '2026-12-30T09:00:00.000Z'
  const save = (unitPrice: string) => ({
    invoice: () => invoicesRouter.createCaller(ctx).create({ businessId: 'b', issueDate: day, ...money, lineItems: [{ ...line, unitPrice }] }),
    quote: () => quotesRouter.createCaller(ctx).create({ businessId: 'b', issueDate: day, ...money, lineItems: [{ ...line, unitPrice }] }),
    'instant invoice': () =>
      instantInvoiceRouter.createCaller(ctx).save({ sellerName: 'Shop', sellerVat: '300000000000003', sellerAddress: 'Riyadh', clientName: 'x', issueDate: day, ...money, lineItems: [{ ...line, unitPrice }] }),
    'credit note': () => zatcaRouter.createCaller(ctx).createNote({ invoiceId: 'i', kind: 'credit-note', reason: 'r', lines: [{ description: 'x', qty: '1', unitPrice }] }),
  })
  for (const what of ['invoice', 'quote', 'instant invoice', 'credit note'] as const) {
    for (const price of ['0.125', '٠٫١٢٥']) {
      it(`is refused by name for a new ${what}, and nothing is saved (${price})`, async () => {
        vi.stubEnv('ZATCA_ENV', 'sandbox')
        load({ businesses: [{ id: 'b', ownerId: 'u' }], invoices: [], quotes: [], clients: [] })
        await expect(save(price)[what]()).rejects.toThrow('LINE_PRICE_DECIMALS')
        expect([tables.invoices, tables.quotes, tables.clients]).toEqual([[], [], []])
        expect(sanitizeClientMessage('LINE_PRICE_DECIMALS')).toBe('LINE_PRICE_DECIMALS')
      })
    }
  }

  it('an installed app, which sends the price already cut to two decimals, gets the answer it always got', async () => {
    load({ businesses: [{ id: 'b', ownerId: 'u' }], invoices: [] })
    await expect(save('0.13').invoice()).rejects.toThrow('INVALID_INVOICE_TOTALS')
  })
})

describe('the list says which invoices are held for clearance, as the invoice page does', () => {
  const held = async (env: string) => {
    vi.stubEnv('ZATCA_ENV', env)
    const row = { ownerId: 'u', businessId: 'b', status: 'unpaid', icv: null, zatcaKind: null, zatcaSubtype: null, egsUnitId: null, issueDate: new Date(), createdAt: new Date(), dueDate: null }
    load({
      egs_units: [{ id: 'e', businessId: 'b', env, status: 'active', createdAt: new Date(0) }],
      clients: [{ id: 'company', vatNumber: '310000000000003', idScheme: null, idValue: null }, { id: 'person', vatNumber: null, idScheme: null, idValue: null }],
      invoices: [
        { ...row, id: 'waiting', clientId: 'company', zatcaStatus: 'queued' },
        { ...row, id: 'cleared', clientId: 'company', zatcaStatus: 'cleared' },
        { ...row, id: 'consumer', clientId: 'person', zatcaStatus: 'queued' },
        { ...row, id: 'walk-in', clientId: null, zatcaStatus: 'queued' },
      ],
    })
    return (await invoicesRouter.createCaller(ctx).list()).filter((i) => i.zatcaHold).map((i) => i.id)
  }
  it('for a live connection only', async () => {
    expect(await held('production')).toEqual(['waiting'])
    expect(await held('sandbox')).toEqual([])
  })
})
