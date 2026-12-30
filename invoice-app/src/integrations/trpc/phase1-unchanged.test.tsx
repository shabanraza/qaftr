/**
 * With ZATCA_ENV unset, a business that never connected sees and gets exactly
 * what it did before Phase 2. The expected values are written out, and the first
 * block also passes on the code from before Phase 2 sending was added.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ComponentType, ReactNode } from 'react'
import { fakeDb } from '#/test/fake-db'
import { savedInvoiceToPdf } from '#/lib/workspace/saved-invoice-pdf'
import { groupByMonth, monthSalesTotal, overallTotals } from '#/lib/workspace/money-totals'

const tables: Record<string, Array<Record<string, unknown>>> = {}
const page = vi.hoisted(() => ({ data: {} as Record<string, unknown> }))
vi.mock('#/db', () => ({ db: fakeDb(tables) }))
vi.mock('#/lib/auth', () => ({ auth: {} }))
vi.mock('#/integrations/trpc/invoice-seq', () => ({ nextInvoiceSeq: async () => 9, isUniqueViolation: () => false, retireInvoiceSeq: async () => {} }))
vi.mock('#/integrations/trpc/react', () => {
  const node = (name: string): unknown =>
    new Proxy(() => {}, { get: (_, k) => (k === 'queryOptions' || k === 'queryFilter' || k === 'mutationOptions' ? () => ({ name }) : node(`${name}.${String(k)}`)) })
  return { useTRPC: () => node('') }
})
vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ name }: { name: string }) => ({ data: page.data[name], isPending: false, isLoading: false, error: null, refetch: vi.fn() }),
  useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false, isError: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<object>()),
  createFileRoute: () => (options: object) => ({ options, useParams: () => ({ id: 'i1' }), useSearch: () => ({ lang: 'en' }) }),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}))
vi.mock('#/components/workspace/WorkspaceShell', () => ({
  NewDocumentButton: () => null,
  WorkspaceShell: ({ title, children }: { title: string; children: ReactNode }) => (
    <main>
      <h1>{title}</h1>
      {children}
    </main>
  ),
}))

const { invoicesRouter } = await import('./routers/invoices')
const { quotesRouter } = await import('./routers/quotes')
const { Route } = await import('#/routes/workspace/invoices/$id')
const ctx = { userId: 'u', request: new Request('http://localhost') }

const address = { street: 'King Fahd Road', buildingNumber: '1234', additionalNumber: null, district: 'Al Olaya', city: 'Riyadh', postalCode: '12211' }
const business = { id: 'b', ownerId: 'u', nameAr: 'مؤسسة النور', nameEn: 'Al Noor', vatNumber: '300000000000003', crNumber: '1010010000', address: null, bankName: null, iban: null, logoUrl: null, phone: null, email: null, ...address }
const client = { id: 'c', ownerId: 'u', name: 'Riyadh Supplies', vatNumber: '310000000000003', country: 'SA', idScheme: null, idValue: null, phone: null, email: null, ...address }
const never = {
  zatcaStatus: 'not_required', zatcaKind: null, zatcaSubtype: null, zatcaParties: null, zatcaLastError: null, zatcaUuid: null, icv: null, pih: null, egsUnitId: null, qrPayload: null,
  issueDateKsa: null, issueTimeKsa: null, signedAt: null, reportedAt: null, reportDueAt: null, clearedXmlKey: null, clearedXmlPending: null, signedXmlKey: null, billingReferenceInvoiceId: null, adjustmentReason: null,
}
const invoice = (n: number, over: object = {}) => ({
  id: `i${n}`, ownerId: 'u', businessId: 'b', clientId: 'c', seqNumber: n, status: 'unpaid', issueDate: new Date('2026-11-20T09:00:00Z'), dueDate: null, supplyDate: null, poNumber: null,
  currency: 'SAR', notes: null, subtotal: '125.00', vatAmount: '18.75', total: '143.75', createdAt: new Date('2026-11-20T09:00:00Z'), updatedAt: new Date('2026-11-20T09:00:00Z'), ...never, ...over,
})
const PAGE =
  'INV-001 · 20 Nov 2026UnpaidTax invoice143.75 SARSellerAl NoorVAT: 300000000000003CustomerRiyadh SuppliesVAT: 310000000000003Issue date20 Nov 2026' +
  'DescriptionQtyPriceTotal excl. VATBolts1,000 × 0.13 1,0000.13 125.00 Subtotal125.00 SARVAT 15%18.75 SARTotal143.75 SARShare via WhatsAppDownload PDFMark as paid'
// 1000 at 0.125, saved as 0.13.
const bolts = { description: 'Bolts', qty: '1000.000', unitPrice: '0.13', lineTotal: '125.00', sortOrder: 0 }

beforeEach(() => {
  vi.stubEnv('ZATCA_ENV', undefined)
  for (const k of Object.keys(tables)) delete tables[k]
  Object.assign(tables, { businesses: [business], clients: [client], egs_units: [], invoices: [invoice(1)], line_items: [{ id: 'l1', invoiceId: 'i1', ...bolts }] })
})

describe('ZATCA_ENV unset, never connected: what it always was', () => {
  it('a quote becomes an invoice with the same amounts, old VAT rounding included', async () => {
    for (const money of [
      { subtotal: '125.00', vatAmount: '18.75', total: '143.75' },
      { subtotal: '100.10', vatAmount: '15.01', total: '115.11' },
    ]) {
      const line = money.subtotal === '125.00' ? bolts : { ...bolts, qty: '1.000', unitPrice: '100.10', lineTotal: '100.10' }
      Object.assign(tables, { quotes: [{ id: 'q', ownerId: 'u', businessId: 'b', clientId: 'c', seqNumber: 1, currency: 'SAR', notes: 'n', ...money }], quote_line_items: [{ id: 'q1', quoteId: 'q', ...line }], line_items: [] })
      const made = await quotesRouter.createCaller(ctx).convertToInvoice({ id: 'q' })
      expect(made).toMatchObject({ ...money, status: 'unpaid', currency: 'SAR', notes: 'n', clientId: 'c', seqNumber: 9 })
      expect(tables.line_items!.map(({ id: _, invoiceId: __, ...l }) => l)).toEqual([line])
    }
  })

  it('the PDF carries the same data', async () => {
    const got = await invoicesRouter.createCaller(ctx).get({ id: 'i1' })
    expect(savedInvoiceToPdf(got)).toMatchObject({
      invoiceType: 'standard', zatcaQr: null, seqNumber: 1, issueDate: new Date('2026-11-20T09:00:00Z'), supplyDate: null, dueDate: null, bank: null,
      subtotal: '125.00', vatAmount: '18.75', total: '143.75', currency: 'SAR',
      business: { nameAr: 'مؤسسة النور', nameEn: 'Al Noor', vatNumber: '300000000000003', crNumber: '1010010000' },
      client: { name: 'Riyadh Supplies', vatNumber: '310000000000003' },
      lineItems: [{ description: 'Bolts', qty: '1000.000', unitPrice: '0.13', lineTotal: '125.00' }],
    })
  })

  it('the invoice page shows the same words and every button works', async () => {
    page.data = { '.invoices.get': await invoicesRouter.createCaller(ctx).get({ id: 'i1' }), '.zatca.status': { env: null, gate: 'ZATCA_DISABLED', unit: null, allowance: { used: 0, limit: 3 }, problem: null } }
    const Page = (Route as unknown as { options: { component: ComponentType } }).options.component
    const { container } = render(<Page />)
    expect(container.textContent!.replace(/\u00a0/g, ' ')).toBe(PAGE)
    const buttons = screen.getAllByRole<HTMLButtonElement>('button')
    expect(buttons.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Share via WhatsApp', 'Download PDF', 'Mark as paid'])
    expect(buttons.some((b) => b.disabled)).toBe(false)
  })

  it('the list and Reports give the same figures', async () => {
    tables.invoices = [invoice(1), invoice(2, { status: 'paid', subtotal: '100.00', vatAmount: '15.00', total: '115.00' }), invoice(3, { status: 'draft' }), invoice(4, { dueDate: new Date('2026-11-21T09:00:00Z') })]
    const list = await invoicesRouter.createCaller(ctx).list()
    expect(list.map((i) => [i.id, i.status, i.total, i.zatcaStatus])).toEqual([
      ['i1', 'unpaid', '143.75', 'not_required'],
      ['i2', 'paid', '115.00', 'not_required'],
      ['i3', 'draft', '143.75', 'not_required'],
      ['i4', 'overdue', '143.75', 'not_required'],
    ])
    expect(groupByMonth(list).map(({ invoices: _, ...m }) => m)).toEqual([{ monthKey: '2026-11', count: 3, subtotal: '350.00', vatAmount: '52.50', total: '402.50', paidTotal: '115.00' }])
    expect(overallTotals(list)).toEqual({ salesCount: 3, totalVat: '52.50', totalSales: '402.50' })
    expect(monthSalesTotal(list, new Date('2026-11-25T09:00:00Z'))).toBe('402.50')
  })
})

describe('ZATCA_ENV unset, never connected: the new fields say nothing', () => {
  it('no hold, no test label, no lock, one date', async () => {
    const quiet = { zatcaTest: false, locked: false, enteredDate: null, clearedXmlMissing: false, documentDate: new Date('2026-11-20T09:00:00Z') }
    const caller = invoicesRouter.createCaller(ctx)
    expect(await caller.get({ id: 'i1' })).toMatchObject({ ...quiet, zatcaHold: false })
    expect((await caller.list())[0]).toMatchObject({ ...quiet, zatcaHold: false })
  })
})
