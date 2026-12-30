// The pages report each ZATCA step to analytics; what an event holds is tested in track-zatca.test.ts.
import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentType, ReactNode } from 'react'

const page = vi.hoisted(() => ({ data: {} as Record<string, unknown>, answer: {} as Record<string, () => Promise<unknown>> }))
const track = vi.hoisted(() => vi.fn())
vi.mock('#/lib/analytics/track', () => ({ track }))
vi.mock('#/integrations/trpc/react', () => {
  const node = (name: string): unknown =>
    new Proxy(() => {}, { get: (_, k) => (k === 'queryOptions' || k === 'queryFilter' || k === 'mutationOptions' ? () => ({ name }) : node(`${name}.${String(k)}`)) })
  return { useTRPC: () => node('') }
})
vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ name }: { name: string }) => ({ data: page.data[name], isPending: false, isLoading: false, error: null, refetch: vi.fn() }),
  useMutation: ({ name }: { name: string }) => {
    const mutateAsync = async () => page.answer[name]!()
    return { mutateAsync, mutate: () => void mutateAsync().catch(() => {}), isPending: false, isError: false }
  },
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<object>()),
  createFileRoute: () => (options: object) => ({ options, useParams: () => ({ id: 'i1' }), useSearch: () => ({ lang: 'en' }) }),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}))
vi.mock('./WorkspaceShell', () => ({ NewDocumentButton: () => null, WorkspaceShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }))

const { Route: Invoice } = await import('#/routes/workspace/invoices/$id')
const { Route: Settings } = await import('#/routes/workspace/business')

const unit = { id: 'u', commonName: 'Qaftr-EGS-1', certNotAfter: new Date(Date.now() + 9e9), autoSend: true }
const status = { env: 'production', gate: null, hasBusiness: true, sellerReady: true, sandboxOtp: null, allowance: { used: 0, limit: 3 }, problem: null, unit }
const invoice = {
  id: 'i1', seqNumber: 1, status: 'unpaid', issueDate: new Date('2026-11-20'), documentDate: new Date('2026-11-20'), enteredDate: null, subtotal: '100.00', vatAmount: '15.00', total: '115.00',
  business: { nameAr: 'مؤسسة النور', nameEn: 'Al Noor', vatNumber: '300000000000003' }, client: { name: 'Riyadh Supplies', vatNumber: '310000000000003' },
  lineItems: [{ description: 'Item', qty: '1', unitPrice: '100.00', lineTotal: '100.00' }],
  zatcaStatus: 'draft', zatcaKind: null, zatcaSubtype: null, zatcaLastError: null, zatcaHold: false, zatcaTest: false, icv: null, locked: false, clearedXmlMissing: false, original: null,
}
const show = (route: unknown) => {
  const Page = (route as { options: { component: ComponentType } }).options.component
  render(<Page />)
}
const names = () => track.mock.calls.map(([name, p]) => [name, p.trigger ?? p.mode ?? null, p.result ?? p.error_code ?? null])

beforeEach(() => {
  track.mockClear()
  localStorage.setItem('qaftr:analytics-consent', 'granted')
  page.data = { '.zatca.status': status, '.invoices.get': invoice }
  page.answer = { '.zatca.issueInvoice': async () => ({ status: 'cleared' }), '.zatca.retrySubmission': async () => ({ status: 'pending_clearance' }) }
})

it('Send is a manual send', async () => {
  show(Invoice)
  fireEvent.click(screen.getByRole('button', { name: 'Send to ZATCA' }))
  await waitFor(() => expect(names()).toEqual([['zatca_send_result', 'manual', 'cleared']]))
  expect(track.mock.calls[0]![1]).toMatchObject({ environment: 'production', invoice_type: 'full', document: 'invoice' })
})

it('a queued invoice is sent by the page', async () => {
  page.data['.invoices.get'] = { ...invoice, zatcaStatus: 'queued' }
  show(Invoice)
  await waitFor(() => expect(names()).toEqual([['zatca_send_result', 'automatic', 'cleared']]))
})

it('it is sent even when the ZATCA status could not be loaded', async () => {
  page.data = { '.invoices.get': { ...invoice, zatcaStatus: 'queued' } }
  const issue = vi.fn(async () => ({ status: 'cleared' }))
  page.answer['.zatca.issueInvoice'] = issue
  show(Invoice)
  await waitFor(() => expect(issue).toHaveBeenCalledTimes(1))
})

it.each([
  ['pending_clearance', 'Retry sending', 'unavailable'],
  ['rejected', 'Correct and send again', 'cleared'],
])('resending an invoice that is %s', async (zatcaStatus, name, result) => {
  page.data['.invoices.get'] = { ...invoice, zatcaStatus, zatcaSubtype: 'standard', icv: 1, locked: true }
  show(Invoice)
  fireEvent.click(screen.getByRole('button', { name }))
  await waitFor(() => expect(names()).toEqual([['zatca_resend_click', null, null], ['zatca_send_result', 'manual', result]]))
})

it('the reached limit, once', () => {
  page.data['.zatca.status'] = { ...status, allowance: { used: 3, limit: 3 } }
  show(Invoice)
  expect(names()).toEqual([['zatca_limit_reached', null, null]])
})

it('connecting in Settings', async () => {
  page.data = { '.business.get': { id: 'b', nameAr: 'مؤسسة النور' }, '.seat.members': [], '.zatca.status': { ...status, unit: null, sandboxOtp: '123345', env: 'sandbox' } }
  page.answer = { '.zatca.onboard': () => Promise.reject(new Error('CSR_REJECTED')) }
  show(Settings)
  const form = screen.getByTestId('zatca-onboarding').querySelector('form')!
  fireEvent.change(form.querySelector('input')!, { target: { value: 'Retail' } })
  fireEvent.submit(form)
  await waitFor(() => expect(names()).toEqual([['zatca_connect_start', 'connect', null], ['zatca_connect_failed', 'connect', 'CSR_REJECTED']]))
})
