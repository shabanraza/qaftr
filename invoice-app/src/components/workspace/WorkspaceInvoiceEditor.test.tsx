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

const pdf = vi.hoisted(() => ({ download: vi.fn(async () => undefined) }))
vi.mock('#/lib/instant-invoice/invoice-pdf', async (original) => ({
  ...(await original<typeof import('#/lib/instant-invoice/invoice-pdf')>()),
  downloadInvoicePdf: pdf.download,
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
    <main>
      <WorkspaceInvoiceEditor lang="en" business={business} clients={[b2b]} nextSeq={4} zatcaConnected={false} onSave={onSave} onSaveCustomer={vi.fn(async () => 'c1')} {...overrides} />
    </main>,
  )
  return { onSave }
}

function fillFirstLine() {
  fireEvent.change(screen.getByLabelText('Description 1'), { target: { value: 'Design' } })
  fireEvent.change(screen.getByLabelText('Price 1'), { target: { value: '1000' } })
}

describe('WorkspaceInvoiceEditor', () => {
  beforeEach(() => sessionStorage.clear())

  it('keeps the typed items and customer when you leave the page and come back', () => {
    setup()
    fillFirstLine()
    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'c1' } })
    cleanup()
    setup()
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

  it('starts as a cash sale (simplified) with the seller from the business profile', () => {
    setup()
    expect(screen.getByText('Qaftr Est.')).toBeTruthy()
    expect(within(screen.getByTestId('invoice-type')).getByText('Simplified tax invoice')).toBeTruthy()
    expect(screen.queryByText('Trade name')).toBeNull()
  })

  it('starts as a walk-in sale, without instructions under the field', () => {
    setup()
    const select = screen.getByLabelText('Customer') as HTMLSelectElement
    expect(select.options[select.selectedIndex]!.text).toBe('Walk-in sale (no customer)')
    expect(screen.queryByText(/choose a saved customer/i)).toBeNull()
  })

  it('uses business-style example placeholders in the item rows and notes', () => {
    setup()
    expect((screen.getByLabelText('Description 1') as HTMLInputElement).placeholder).toBe('Monthly IT support services')
    expect((screen.getByLabelText('Qty 1') as HTMLInputElement).placeholder).toBe('1')
    expect((screen.getByLabelText('Price 1') as HTMLInputElement).placeholder).toBe('1,500.00')
    fireEvent.click(screen.getByText('More options'))
    expect((screen.getByLabelText('Notes') as HTMLTextAreaElement).placeholder).toBe('Payment terms')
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

  it('shows only the invoice in Preview, then the form again as it was', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2027-02-01' } })
    const formHidden = () => screen.getByLabelText('Due date').closest('[hidden]') !== null
    const pageHidden = () => screen.getByTestId('preview').closest('[hidden]') !== null
    expect([formHidden(), pageHidden()]).toEqual([false, true])
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
    expect([formHidden(), pageHidden()]).toEqual([true, false])
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to editing' }))
    expect([formHidden(), pageHidden()]).toEqual([false, true])
    expect((screen.getByLabelText('Due date') as HTMLInputElement).value).toBe('2027-02-01')
  })

  it('says why when the PDF could not be made, and clears it on the next try', async () => {
    setup()
    fillFirstLine()
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
    pdf.download.mockRejectedValueOnce(new Error('PDF_LOAD_FAILED'))
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/refresh the page/i)
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    pdf.download.mockRejectedValueOnce(new Error('something else'))
    fireEvent.click(await screen.findByRole('button', { name: 'Download PDF' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/PDF export failed/)
  })

  it('opens Preview at the top and returns to the same place in the form', () => {
    setup()
    const scroller = screen.getByRole('main')
    scroller.scrollTop = 480
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
    expect(scroller.scrollTop).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Back to editing' }))
    expect(scroller.scrollTop).toBe(480)
  })

  it('returns to the form when saving from Preview finds a problem', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save invoice' }))
    await screen.findByRole('alert')
    expect(screen.getByLabelText('Due date').closest('[hidden]')).toBeNull()
  })

  it('keeps the due date in view', () => {
    setup()
    expect(screen.getByLabelText('Due date').closest('details')).toBeNull()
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
    const [input] = onSave.mock.calls[0] as unknown as [Record<string, unknown>]
    expect(input).toMatchObject({ businessId: 'b1', clientId: 'c1', status: 'draft', total: '1150.00' })
  })

  it('offers to send to ZATCA when connected', async () => {
    const { onSave } = setup({ zatcaConnected: true })
    fillFirstLine()
    fireEvent.click(screen.getAllByRole('button', { name: 'Save and send to ZATCA' })[0]!)
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ status: 'unpaid' })))
  })

  it('does not hand out a business invoice before ZATCA clears it', () => {
    setup({ clearanceFirst: true })
    fillFirstLine()
    fireEvent.click(screen.getAllByRole('button', { name: 'Preview' })[0]!)
    const pdf = () => screen.getAllByRole('button', { name: 'Download PDF' })[0] as HTMLButtonElement
    expect(pdf().disabled).toBe(false)
    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'c1' } })
    expect(pdf().disabled).toBe(true)
    expect(screen.getAllByText(/once it is saved and ZATCA has cleared it/).length).toBeGreaterThan(0)
  })

  it('waits while the connection is being looked up, without the clearance text', () => {
    setup({ clearanceLoading: true })
    fillFirstLine()
    fireEvent.click(screen.getAllByRole('button', { name: 'Preview' })[0]!)
    const pdf = () => screen.getAllByRole('button', { name: 'Download PDF' })[0] as HTMLButtonElement
    expect(pdf().disabled).toBe(false)
    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'c1' } })
    expect(pdf().disabled).toBe(true)
    expect(screen.queryByText(/ZATCA has cleared it/)).toBeNull()
  })

  it('warns when a business customer has no full address', () => {
    setup({ clients: [{ ...b2b, city: null }] })
    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'c1' } })
    expect(screen.getByText(/address is incomplete/)).toBeTruthy()
  })

  it('adds a customer in a pop-up, keeps the items and picks the new customer', async () => {
    const onSaveCustomer = vi.fn(async () => 'c1')
    setup({ onSaveCustomer })
    fillFirstLine()
    fireEvent.click(screen.getByRole('button', { name: 'Add a new customer' }))
    const dialog = within(screen.getByRole('dialog'))
    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'Al Noor Co' } })
    fireEvent.change(dialog.getByLabelText('VAT number'), { target: { value: '310000000000003' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add customer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(onSaveCustomer).toHaveBeenCalledWith(expect.objectContaining({ name: 'Al Noor Co', vatNumber: '310000000000003' }), undefined)
    expect((screen.getByLabelText('Customer') as HTMLSelectElement).value).toBe('c1')
    expect((screen.getByLabelText('Description 1') as HTMLInputElement).value).toBe('Design')
  })

  it('checks the customer before saving and keeps the pop-up open if saving fails', async () => {
    const onSaveCustomer = vi.fn(async () => {
      throw new Error('INTERNAL_ERROR')
    })
    setup({ onSaveCustomer })
    fireEvent.click(screen.getByRole('button', { name: 'Add a new customer' }))
    const dialog = within(screen.getByRole('dialog'))
    fireEvent.click(dialog.getByRole('button', { name: 'Add customer' }))
    expect(dialog.getByText('Enter a customer name.')).toBeTruthy()
    expect(onSaveCustomer).not.toHaveBeenCalled()
    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'New Co' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add customer' }))
    expect(await dialog.findByText('Could not save the customer.')).toBeTruthy()
    expect((dialog.getByLabelText('Name') as HTMLInputElement).value).toBe('New Co')
    expect((screen.getByLabelText('Customer', { selector: 'select' }) as HTMLSelectElement).value).toBe('__cash__')
  })

  it('marks letters in a Saudi VAT number while typing', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Add a new customer' }))
    const vat = within(screen.getByRole('dialog')).getByLabelText('VAT number')
    fireEvent.change(vat, { target: { value: '310ab' } })
    expect(vat.getAttribute('aria-invalid')).toBe('true')
    fireEvent.change(vat, { target: { value: '310' } })
    expect(vat.getAttribute('aria-invalid')).toBeNull()
  })

  it('does not accept letters in the quantity and price', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Price 1'), { target: { value: '12a' } })
    fireEvent.change(screen.getByLabelText('Qty 1'), { target: { value: 'two' } })
    expect((screen.getByLabelText('Price 1') as HTMLInputElement).value).toBe('12')
    expect((screen.getByLabelText('Qty 1') as HTMLInputElement).value).toBe('')
  })

  it.each([
    ['a price that is not a number', 'Price 1', '1.2.3'],
    ['a negative price', 'Price 1', '-5'],
    ['a zero quantity', 'Qty 1', '0'],
    ['a price without a description', 'Description 1', ''],
    ['a description without a price', 'Price 1', ''],
  ])('marks %s and does not save', async (_name, label, value) => {
    const { onSave } = setup()
    fillFirstLine()
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }))
    fireEvent.change(screen.getByLabelText('Description 2'), { target: { value: 'Mouse' } })
    fireEvent.change(screen.getByLabelText('Price 2'), { target: { value: '50' } })
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Save invoice' })[0]!)
    expect(await screen.findByText(/Check the marked items/)).toBeTruthy()
    expect(screen.getByLabelText(label).getAttribute('aria-invalid')).toBe('true')
    expect(onSave).not.toHaveBeenCalled()
  })

  it('completes missing customer details in the same pop-up', async () => {
    const onSaveCustomer = vi.fn(async () => 'c1')
    setup({ clients: [{ ...b2b, street: null }], onSaveCustomer })
    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'c1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Complete customer details' }))
    const dialog = within(screen.getByRole('dialog'))
    expect((dialog.getByLabelText('Name') as HTMLInputElement).value).toBe('Al Noor Co')
    fireEvent.change(dialog.getByLabelText(/Street/), { target: { value: 'Tahlia' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(onSaveCustomer).toHaveBeenCalledWith(expect.objectContaining({ name: 'Al Noor Co' }), 'c1'))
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
    render(<WorkspaceInvoiceEditor lang="en" business={business} clients={[]} nextSeq={4} zatcaConnected={false} onSave={onSave} onSaveCustomer={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Description 1'), { target: { value: 'Design' } })
    fireEvent.change(screen.getByLabelText('Price 1'), { target: { value: '1000' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Save invoice' })[0]!)
    expect((await screen.findAllByText(/free plan limit/)).length).toBeGreaterThan(0)
  })
})

describe('a price with more than two decimals', () => {
  beforeEach(() => sessionStorage.clear())
  const price = (value: string) => fireEvent.change(screen.getByLabelText('Price 1'), { target: { value } })

  it('says so at the price, keeps what was typed, and does not save or print a rounded price', async () => {
    const { onSave } = setup()
    fillFirstLine()
    expect(screen.queryByText(/at most 2 decimals/)).toBeNull()
    price('0.125')
    const field = screen.getByLabelText<HTMLInputElement>('Price 1')
    expect(field.value).toBe('0.125')
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(field.getAttribute('aria-describedby')!)!.textContent).toMatch(/at most 2 decimals/)
    for (const name of ['Save invoice', 'Save draft']) fireEvent.click(screen.getAllByRole('button', { name })[0]!)
    expect(onSave).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('button', { name: 'Preview' })[0]!)
    fireEvent.click(screen.getAllByRole('button', { name: 'Download PDF' })[0]!)
    expect(screen.queryByRole('button', { name: 'Back to editing' })).toBeNull()
    price('0.12')
    expect(screen.queryByText(/at most 2 decimals/)).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: 'Save invoice' })[0]!)
    await waitFor(() => expect(onSave).toHaveBeenCalled())
  })

  it('in Arabic, with Arabic digits', () => {
    setup({ lang: 'ar' })
    fireEvent.change(screen.getByLabelText('السعر 1'), { target: { value: '٠٫١٢٥' } })
    expect(screen.getByText(/منزلتين عشريتين/)).toBeTruthy()
  })
})
