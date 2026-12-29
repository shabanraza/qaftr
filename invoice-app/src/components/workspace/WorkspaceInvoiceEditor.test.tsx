import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { EditorBusiness, EditorClient } from '#/lib/workspace/invoice-editor'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, hash, search, ...rest }: { children: React.ReactNode; to: string; hash?: string; search?: unknown }) => (
    <a href={hash ? `${to}#${hash}` : to} data-search={JSON.stringify(search ?? {})} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('./InvoicePagePreview', () => ({
  InvoicePagePreview: ({ invoice }: { invoice: { client: { name: string } | null; total: string } }) => (
    <div data-testid="preview">
      {invoice.client?.name} {invoice.total}
    </div>
  ),
}))

const { WorkspaceInvoiceEditor } = await import('./WorkspaceInvoiceEditor')

const business: EditorBusiness = {
  id: 'b1', nameAr: 'مؤسسة قافتر', nameEn: 'Qaftr Est.', vatNumber: '300000000000003', address: null, logoUrl: null,
  crNumber: '1010010000', street: 'King Fahd', buildingNumber: '1234', additionalNumber: '5678', district: 'Olaya', city: 'Riyadh', postalCode: '12345',
}
const b2b: EditorClient = {
  id: 'c1', name: 'Al Noor Co', vatNumber: '310000000000003', email: null, phone: null, country: 'SA', idScheme: null, idValue: null,
  street: 'Tahlia', buildingNumber: '1111', additionalNumber: '2222', district: 'Rawdah', city: 'Jeddah', postalCode: '23456',
}

function setup(overrides: Partial<React.ComponentProps<typeof WorkspaceInvoiceEditor>> = {}) {
  const onSave = vi.fn(async () => undefined)
  render(
    <WorkspaceInvoiceEditor lang="en" business={business} clients={[b2b]} nextSeq={4} zatcaConnected={false} onSave={onSave} {...overrides} />,
  )
  return { onSave }
}

function fillFirstLine() {
  fireEvent.change(screen.getByLabelText('Description 1'), { target: { value: 'Design' } })
  fireEvent.change(screen.getByLabelText('Price 1'), { target: { value: '1000' } })
}

describe('WorkspaceInvoiceEditor', () => {
  beforeEach(() => sessionStorage.clear())

  it('keeps the typed items when you leave to add a customer and come back with them', () => {
    setup()
    fillFirstLine()
    cleanup()
    setup({ initialClientId: 'c1' })
    expect((screen.getByLabelText('Description 1') as HTMLInputElement).value).toBe('Design')
    expect((screen.getByLabelText('Price 1') as HTMLInputElement).value).toBe('1000')
    expect((screen.getByLabelText('Customer') as HTMLSelectElement).value).toBe('c1')
  })

  it('starts empty again once the invoice is saved', async () => {
    const { onSave } = setup()
    fillFirstLine()
    fireEvent.click(screen.getAllByRole('button', { name: 'Save invoice' })[0]!)
    await waitFor(() => expect(onSave).toHaveBeenCalled())
    await waitFor(() => expect(sessionStorage.length).toBe(0))
    cleanup()
    setup()
    expect((screen.getByLabelText('Description 1') as HTMLInputElement).value).toBe('')
  })

  it("never shows another business's unsaved invoice", () => {
    setup()
    fillFirstLine()
    cleanup()
    setup({ business: { ...business, id: 'b2' } })
    expect((screen.getByLabelText('Description 1') as HTMLInputElement).value).toBe('')
  })

  it('reports a customer change, so a refresh does not bring back the one from the link', () => {
    const onCustomerChange = vi.fn()
    setup({ initialClientId: 'c1', onCustomerChange })
    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: '' } })
    expect(onCustomerChange).toHaveBeenCalledOnce()
  })

  it('starts as a cash sale (simplified) with the seller from the business profile', () => {
    setup()
    expect(screen.getByText('Qaftr Est.')).toBeTruthy()
    expect(within(screen.getByTestId('invoice-type')).getByText('Simplified tax invoice')).toBeTruthy()
    expect(screen.queryByText('Trade name')).toBeNull()
  })

  it('explains that the default is a walk-in sale and how to pick or add a customer', () => {
    setup()
    const select = screen.getByLabelText('Customer') as HTMLSelectElement
    expect(select.options[select.selectedIndex]!.text).toBe('Walk-in sale (no customer)')
    const hint = screen.getByTestId('customer-hint')
    expect(hint.textContent).toMatch(/choose a saved customer/i)
    expect(hint.textContent).toMatch(/\+/)
    expect(select.getAttribute('aria-describedby')).toBe(hint.id)
  })

  it('uses business-style example placeholders in the item rows and notes', () => {
    setup()
    expect((screen.getByLabelText('Description 1') as HTMLInputElement).placeholder).toBe('Monthly IT support services')
    expect((screen.getByLabelText('Qty 1') as HTMLInputElement).placeholder).toBe('1')
    expect((screen.getByLabelText('Price 1') as HTMLInputElement).placeholder).toBe('1,500.00')
    fireEvent.click(screen.getByText('More options'))
    expect((screen.getByLabelText('Notes') as HTMLTextAreaElement).placeholder).toMatch(/payment terms.*PO number/i)
  })

  it('drops the customer hint once a customer is chosen', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'c1' } })
    expect(screen.queryByTestId('customer-hint')).toBeNull()
    expect(screen.getByLabelText('Customer').getAttribute('aria-describedby')).toBeNull()
  })

  it('switches to a tax invoice when a customer with a VAT number is picked', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'c1' } })
    expect(within(screen.getByTestId('invoice-type')).getByText('Tax invoice')).toBeTruthy()
    expect(screen.getByTestId('preview').textContent).toContain('Al Noor Co')
  })

  it('totals the rows with 15% VAT and feeds the preview', () => {
    setup()
    fillFirstLine()
    expect(within(screen.getAllByTestId('invoice-totals')[0]!).getAllByText(/1,150\.00/).length).toBeGreaterThan(0)
    expect(screen.getByTestId('preview').textContent).toContain('1150.00')
  })

  it('adds a row on Enter in the last price field', () => {
    setup()
    fillFirstLine()
    fireEvent.keyDown(screen.getByLabelText('Price 1'), { key: 'Enter' })
    expect(screen.getByLabelText('Description 2')).toBeTruthy()
  })

  it('shows item amounts before VAT, so they add up to the subtotal to the halala', () => {
    setup()
    fillFirstLine()
    const row = within(screen.getByLabelText('Price 1').closest('li')!)
    expect(row.getByTestId('line-total').textContent).toMatch(/1,000\.00/)
    const totals = screen.getByTestId('invoice-totals').textContent
    expect(totals).toMatch(/1,000\.00/)
    expect(totals).toMatch(/150\.00/)
    expect(totals).toMatch(/1,150\.00/)
  })

  it('names the item columns once above the rows', () => {
    setup()
    fillFirstLine()
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }))
    const header = within(screen.getByTestId('item-columns'))
    for (const name of ['Description', 'Qty', 'Price', 'Total excl. VAT']) expect(header.getByText(name)).toBeTruthy()
  })

  it('has one save bar, so the total and Save are never repeated', () => {
    setup()
    expect(screen.getAllByTestId('invoice-totals')).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Save invoice' })).toHaveLength(1)
  })

  it('opens the preview beside the form only when asked', () => {
    setup()
    const toggle = screen.getByRole('button', { name: 'Show preview' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Hide preview' }).getAttribute('aria-expanded')).toBe('true')
  })

  it('keeps the due date in view and shows the number the invoice will get', () => {
    setup()
    expect(screen.getByLabelText('Due date').closest('details')).toBeNull()
    expect(screen.getByTestId('invoice-meta').textContent).toContain('INV-004')
  })

  it('asks for an item before saving', async () => {
    const { onSave } = setup()
    fireEvent.click(screen.getAllByRole('button', { name: 'Save invoice' })[0]!)
    expect((await screen.findAllByText('Add at least one item with a price.')).length).toBeGreaterThan(0)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('saves a draft linked to the customer', async () => {
    const { onSave } = setup()
    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'c1' } })
    fillFirstLine()
    fireEvent.click(screen.getAllByRole('button', { name: 'Save draft' })[0]!)
    await waitFor(() => expect(onSave).toHaveBeenCalled())
    const [input, opts] = onSave.mock.calls[0] as unknown as [Record<string, unknown>, { sendToZatca: boolean }]
    expect(input).toMatchObject({ businessId: 'b1', clientId: 'c1', status: 'draft', total: '1150.00' })
    expect(opts.sendToZatca).toBe(false)
  })

  it('offers to send to ZATCA when connected', async () => {
    const { onSave } = setup({ zatcaConnected: true })
    fillFirstLine()
    fireEvent.click(screen.getAllByRole('button', { name: 'Save and send to ZATCA' })[0]!)
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ status: 'unpaid' }), { sendToZatca: true }))
  })

  it('warns when a business customer has no full address', () => {
    setup({ clients: [{ ...b2b, city: null }] })
    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'c1' } })
    expect(screen.getByText(/address is incomplete/)).toBeTruthy()
  })

  it('links the incomplete-customer warning to editing that customer, then back here', () => {
    setup({ clients: [{ ...b2b, city: null }] })
    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'c1' } })
    const link = screen.getByRole('link', { name: 'Complete customer details' })
    expect(JSON.parse(link.getAttribute('data-search') ?? '{}')).toMatchObject({ edit: 'c1', from: 'new-invoice', lang: 'en' })
  })

  it('preselects the customer passed in, e.g. after editing them', () => {
    setup({ initialClientId: 'c1' })
    expect((screen.getByLabelText('Customer') as HTMLSelectElement).value).toBe('c1')
    expect(screen.getByTestId('invoice-type').textContent).toMatch(/Tax invoice/)
  })

  it('ignores an unknown preselected customer', () => {
    setup({ initialClientId: 'gone' })
    expect((screen.getByLabelText('Customer') as HTMLSelectElement).value).toBe('__cash__')
  })

  it('asks to complete the business profile when there is none', () => {
    setup({ business: null })
    expect(screen.getByText(/Complete your business profile/)).toBeTruthy()
    expect((screen.getAllByRole('button', { name: 'Save invoice' })[0] as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows Arabic labels', () => {
    setup({ lang: 'ar' })
    expect(screen.getByLabelText('العميل')).toBeTruthy()
    expect(within(screen.getByTestId('invoice-type')).getByText('فاتورة ضريبية مبسطة')).toBeTruthy()
  })
})

describe('WorkspaceInvoiceEditor save errors', () => {
  it('explains the free plan limit instead of a generic error', async () => {
    const onSave = vi.fn(async () => {
      throw new Error('FREE_INVOICE_LIMIT')
    })
    render(<WorkspaceInvoiceEditor lang="en" business={business} clients={[]} nextSeq={4} zatcaConnected={false} onSave={onSave} />)
    fireEvent.change(screen.getByLabelText('Description 1'), { target: { value: 'Design' } })
    fireEvent.change(screen.getByLabelText('Price 1'), { target: { value: '1000' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Save invoice' })[0]!)
    expect((await screen.findAllByText(/free plan limit/)).length).toBeGreaterThan(0)
  })
})
