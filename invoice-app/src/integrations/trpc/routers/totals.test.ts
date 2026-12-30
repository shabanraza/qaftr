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
