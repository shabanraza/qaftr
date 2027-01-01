import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { EditorBusiness, EditorClient } from '#/lib/workspace/invoice-editor'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search: _search, ...rest }: { children: React.ReactNode; to: string; search?: unknown }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))

const { WorkspaceQuoteForm } = await import('./WorkspaceQuoteForm')

const business = { id: 'b1', nameAr: 'مؤسسة قافتر', nameEn: 'Qaftr Est.' } as EditorBusiness
const client = { id: 'c1', name: 'Al Noor Co', vatNumber: '310000000000003' } as EditorClient

function setup(overrides: Partial<React.ComponentProps<typeof WorkspaceQuoteForm>> = {}) {
  const props = {
    lang: 'en' as const,
    business,
    clients: [client],
    onCreateClient: vi.fn(async () => ({ id: 'new' })),
    onCreateQuote: vi.fn(async () => undefined),
    onSaveCustomer: vi.fn(async () => 'c1'),
    ...overrides,
  }
  render(<WorkspaceQuoteForm {...props} />)
  return props
}

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save Quote' }))

describe('WorkspaceQuoteForm', () => {
  it('has the seller line, customer and valid-until on top, and one total bar', () => {
    setup()
    expect(screen.getByText('Qaftr Est.')).toBeTruthy()
    expect(screen.getByLabelText('Customer', { selector: 'select' })).toBeTruthy()
    expect(screen.getByLabelText('Valid until date').closest('details')).toBeNull()
    expect(screen.getByLabelText('Additional notes or terms').closest('details')).toBeTruthy()
    expect(screen.getByTestId('item-columns')).toBeTruthy()
    expect(screen.getAllByTestId('invoice-totals')).toHaveLength(1)
    expect(screen.queryByText(/Item #|Line Items|Customer Details/)).toBeNull()
  })

  it('saves a manually typed customer first, then the quote with the same amounts', async () => {
    const { onCreateClient, onCreateQuote } = setup()
    type('Customer name', ' Walk In ')
    type('Customer VAT number (optional)', '310000000000003')
    type('Description 1', 'Design')
    type('Qty 1', '3')
    type('Price 1', '33.33')
    save()
    await waitFor(() => expect(onCreateQuote).toHaveBeenCalled())
    expect(onCreateClient).toHaveBeenCalledWith({ name: 'Walk In', vatNumber: '310000000000003' })
    expect(onCreateQuote).toHaveBeenCalledWith(
      expect.objectContaining({
        businessId: 'b1', clientId: 'new', currency: 'SAR', subtotal: '99.99', vatAmount: '15.00', total: '114.99',
        lineItems: [{ description: 'Design', qty: '3', unitPrice: '33.33', lineTotal: '99.99', sortOrder: 0 }],
      }),
    )
  })

  it('does not save the typed customer again when the quote failed and is saved again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const onCreateQuote = vi.fn(async () => undefined).mockRejectedValueOnce(new Error('offline'))
    let made = 0
    const { onCreateClient } = setup({ onCreateQuote, onCreateClient: vi.fn(async () => ({ id: `new${++made}` })) })
    type('Customer name', 'Walk In')
    type('Description 1', 'Design')
    type('Price 1', '100')
    save()
    await screen.findByText(/error occurred while saving/)
    save()
    await waitFor(() => expect(onCreateQuote).toHaveBeenCalledTimes(2))
    expect(onCreateClient).toHaveBeenCalledTimes(1)
    expect(onCreateQuote).toHaveBeenLastCalledWith(expect.objectContaining({ clientId: 'new1' }))
  })

  it('saves another customer when the name was changed after a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const onCreateQuote = vi.fn(async () => undefined).mockRejectedValueOnce(new Error('offline'))
    const { onCreateClient } = setup({ onCreateQuote })
    type('Customer name', 'Walk In')
    type('Description 1', 'Design')
    type('Price 1', '100')
    save()
    await screen.findByText(/error occurred while saving/)
    type('Customer name', 'Someone Else')
    save()
    await waitFor(() => expect(onCreateQuote).toHaveBeenCalledTimes(2))
    expect(onCreateClient).toHaveBeenCalledTimes(2)
  })

  it('has nothing to delete while its only item is empty', () => {
    setup()
    const remove = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Remove item 1' })
    expect(remove().disabled).toBe(true)
    type('Description 1', 'Design')
    expect(remove().disabled).toBe(false)
    fireEvent.click(remove())
    expect((screen.getByLabelText('Description 1') as HTMLInputElement).value).toBe('')
    expect(remove().disabled).toBe(true)
  })

  it('links a saved customer without creating another', async () => {
    const { onCreateClient, onCreateQuote } = setup()
    type('Customer', 'c1')
    expect(screen.queryByLabelText('Customer name')).toBeNull()
    type('Description 1', 'Design')
    type('Price 1', '1000')
    save()
    await waitFor(() => expect(onCreateQuote).toHaveBeenCalledWith(expect.objectContaining({ clientId: 'c1', total: '1150.00' })))
    expect(onCreateClient).not.toHaveBeenCalled()
  })

  it('asks for a customer name and checks the VAT number', async () => {
    const { onCreateQuote } = setup()
    save()
    expect(await screen.findByText('Customer name is required.')).toBeTruthy()
    type('Customer name', 'A')
    type('Customer VAT number (optional)', '123')
    save()
    expect(await screen.findByText(/VAT number: 15 digits/)).toBeTruthy()
    expect(onCreateQuote).not.toHaveBeenCalled()
  })

  it.each([
    ['Price 1', '0'],
    ['Price 1', '1.2.3'],
    ['Qty 1', '0'],
    ['Description 1', ''],
  ])('marks a bad %s (%s) and does not save', async (label, value) => {
    const { onCreateQuote } = setup()
    type('Customer', 'c1')
    type('Description 1', 'Design')
    type('Price 1', '10')
    type(label, value)
    save()
    expect(await screen.findByText(/Please fill all line items/)).toBeTruthy()
    expect(screen.getByLabelText(label).getAttribute('aria-invalid')).toBe('true')
    expect(onCreateQuote).not.toHaveBeenCalled()
  })

  it('does not save without an item', async () => {
    const { onCreateQuote } = setup()
    type('Customer', 'c1')
    save()
    expect(await screen.findByText(/Please fill all line items/)).toBeTruthy()
    expect(onCreateQuote).not.toHaveBeenCalled()
  })

  it('adds a customer in the pop-up and picks it, without submitting the quote', async () => {
    const { onSaveCustomer, onCreateQuote } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Add a new customer' }))
    const dialog = within(screen.getByRole('dialog'))
    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'Al Noor Co' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add customer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(onSaveCustomer).toHaveBeenCalled()
    expect((screen.getByLabelText('Customer', { selector: 'select' }) as HTMLSelectElement).value).toBe('c1')
    expect(screen.queryByText('Customer name is required.')).toBeNull()
    expect(onCreateQuote).not.toHaveBeenCalled()
  })

  it('shows the save error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setup({ onCreateQuote: vi.fn(async () => Promise.reject(new Error('x'))) })
    type('Customer', 'c1')
    type('Description 1', 'Design')
    type('Price 1', '10')
    save()
    expect(await screen.findByText('An error occurred while saving the quote.')).toBeTruthy()
  })

  it('works in Arabic, right to left labels', () => {
    setup({ lang: 'ar' })
    expect(screen.getByLabelText('العميل', { selector: 'select' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'حفظ عرض السعر' })).toBeTruthy()
  })
})

describe('a price with more than two decimals', () => {
  it('is marked and not saved', () => {
    const { onCreateQuote, onCreateClient } = setup()
    type('Customer name', 'Walk In')
    type('Description 1', 'Bolts')
    type('Price 1', '0.125')
    expect(screen.getByText(/at most 2 decimals/)).toBeTruthy()
    save()
    expect(onCreateClient).not.toHaveBeenCalled()
    expect(onCreateQuote).not.toHaveBeenCalled()
  })
})
