import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { renderWithRouter } from '#/test/render-with-router'
import { AccountantPacketView } from './AccountantPacketView'
import { MoneyDeskDashboard } from './MoneyDeskDashboard'
import { FirmClientsList } from './FirmClientsList'
import { AccountantAccessCard } from './AccountantAccessCard'

vi.mock('#/integrations/trpc/react', () => ({
  useTRPC: () => ({ invoices: { logEvent: { mutationOptions: () => ({}) } } }),
}))
vi.mock('@tanstack/react-query', () => ({ useMutation: () => ({ mutate: vi.fn() }) }))
vi.mock('./WorkspaceShell', () => ({
  NewMenu: () => null,
  WorkspaceShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}))

const inv = (n: number, over: Record<string, unknown> = {}) => ({
  id: `i${n}`,
  seqNumber: n,
  status: 'unpaid' as const,
  issueDate: new Date('2026-12-02T09:00:00Z'),
  dueDate: new Date('2026-12-05T09:00:00Z'),
  total: '115.00',
  subtotal: '100.00',
  vatAmount: '15.00',
  clientName: 'Horizon',
  zatcaStatus: 'not_required', zatcaTest: false, zatcaHold: false,
  ...over,
})

afterEach(() => vi.restoreAllMocks())

describe('Reports', () => {
  it('uses Arabic-Indic digits for counts and no coloured VAT figure', () => {
    const { container } = render(<AccountantPacketView lang="ar" invoices={[inv(1), inv(2)]} isLoading={false} />)
    const strip = screen.getByTestId('stat-strip')
    expect(within(strip).getByText('٢')).toBeTruthy()
    expect(container.innerHTML).not.toMatch(/emerald|uppercase|min-w-\[800px\]/)
  })

  it('stacks each month on phones and keeps the CSV export and its content', async () => {
    const blobs: Blob[] = []
    URL.createObjectURL = vi.fn((b: Blob) => (blobs.push(b), 'blob:x'))
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<AccountantPacketView lang="en" invoices={[inv(1)]} isLoading={false} />)
    expect(screen.getByTestId('month-stack').textContent).toContain('VAT Collected')
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.readAsText(blobs[0]!)
    })
    const [head, row] = text.replace('\uFEFF', '').split('\n')
    expect(head).toBe('Invoice Number,Issue Date,Subtotal,VAT Amount 15%,Total Amount,Status')
    expect(row).toContain('"100.00","15.00","115.00"')
  })
})

describe('Dashboard tables', () => {
  const headers = (table: HTMLElement) => within(table).getAllByRole('columnheader').map((h) => h.textContent)

  it('gives follow-ups the columns Invoice, Customer, Due, Amount, Status', async () => {
    renderWithRouter(<MoneyDeskDashboard lang="en" clientCount={1} invoices={[inv(1, { dueDate: null })]} />)
    const table = await screen.findByRole('table')
    expect(headers(table)).toEqual(['Invoice', 'Customer', 'Due', 'Amount', 'Status', 'Follow up'])
    expect(table.querySelector('bdi')?.textContent).toBe('Horizon')
    expect(within(table).getAllByRole('columnheader')[3]!.className).toContain('text-end')
  })

  it('reminds with the green WhatsApp icon alone, named for screen readers', async () => {
    renderWithRouter(<MoneyDeskDashboard lang="en" clientCount={1} invoices={[inv(1, { status: 'unpaid' })]} />)
    const button = await screen.findByRole('button', { name: 'Remind on WhatsApp' })
    expect(button.textContent).toBe('')
    expect(button.querySelector('[data-icon=whatsapp] path')?.getAttribute('fill')).toBe('#25D366')
  })

  it('never asks for payment of a credit note', async () => {
    renderWithRouter(<MoneyDeskDashboard lang="en" clientCount={1} invoices={[inv(1, { status: 'unpaid', zatcaKind: 'credit-note' })]} />)
    await screen.findByRole('table')
    expect(screen.queryByRole('button', { name: /WhatsApp|Remind/ })).toBeNull()
  })

  it('does not offer a reminder for an invoice the customer may not have yet, but still lists it', async () => {
    const held = inv(2, { status: 'unpaid', dueDate: null, zatcaHold: true })
    renderWithRouter(<MoneyDeskDashboard lang="en" clientCount={1} invoices={[inv(1, { status: 'unpaid', dueDate: null }), held]} />)
    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(screen.getAllByRole('button', { name: 'Remind on WhatsApp' })).toHaveLength(1)
  })

  it('uses the same columns for recent invoices', async () => {
    renderWithRouter(<MoneyDeskDashboard lang="en" clientCount={1} invoices={[inv(1, { status: 'paid' })]} />)
    const table = await screen.findByRole('table')
    expect(headers(table)).toEqual(['Invoice', 'Customer', 'Date', 'Amount', 'Status', 'Remind'])
    expect(table.textContent).toContain('2 Dec 2026')
  })

  it('leaves drafts out of the month total and count', async () => {
    const today = { issueDate: new Date() }
    renderWithRouter(<MoneyDeskDashboard lang="en" clientCount={1} invoices={[inv(1, today), inv(2, { ...today, status: 'draft', total: '999.00' })]} />)
    const strip = await screen.findByTestId('stat-strip')
    expect(within(strip).getByText('1 invoice')).toBeTruthy()
    expect(strip.textContent).not.toMatch(/999|1,114/)
  })

  it('writes counts in Arabic-Indic digits', async () => {
    renderWithRouter(<MoneyDeskDashboard lang="ar" clientCount={12} invoices={[inv(1)]} />)
    const strip = await screen.findByTestId('stat-strip')
    expect(within(strip).getByText('١٢')).toBeTruthy()
    expect(strip.textContent).not.toMatch(/[0-9]/)
  })
})

describe('status colours', () => {
  it('shows Phase 2 progress and seat state in the standard status colours', async () => {
    renderWithRouter(
      <>
        <FirmClientsList
          lang="en"
          isLoading={false}
          onLeave={vi.fn()}
          clients={[{ membershipId: 'm', businessId: 'b', nameAr: 'أفق', nameEn: 'Horizon', vatNumber: null, since: null, invoiceCount: 1, lastIssued: null, phase2: 'active' }]}
        />
        <AccountantAccessCard
          lang="en"
          members={[{ id: 's', email: 'a@b.sa', state: 'pending', accountantName: null, accountantEmail: null, expiresAt: new Date(), createdAt: new Date(), acceptedAt: null }]}
          inviteLink={null}
          creating={false}
          error={null}
          onInvite={vi.fn()}
          onRevoke={vi.fn()}
          onDismissLink={vi.fn()}
        />
      </>,
    )
    expect((await screen.findByText('Phase 2 onboarded')).className).toContain('text-green-800')
    expect(screen.getByText('Pending').className).toContain('text-orange-800')
  })

  it('offers a retry when the accountant list could not be loaded', async () => {
    const onRetry = vi.fn()
    renderWithRouter(
      <AccountantAccessCard lang="en" members={[]} onRetry={onRetry} inviteLink={null} creating={false} error={null} onInvite={vi.fn()} onRevoke={vi.fn()} onDismissLink={vi.fn()} />,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalled()
    expect(screen.queryByText('No accountant has access yet.')).toBeNull()
  })
})
