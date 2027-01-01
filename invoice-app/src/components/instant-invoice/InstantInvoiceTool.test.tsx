import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithRouter } from '#/test/render-with-router'
import type { InvoiceForPdf } from '#/lib/instant-invoice/invoice-pdf'

const account = vi.hoisted(() => ({
  session: null as null | { user: { id: string } },
  sessionPending: false,
  getSession: vi.fn(),
  fetchZatca: vi.fn(),
  nextNumber: undefined as number | undefined,
  zatcaLoading: false,
  zatca: undefined as undefined | { env: string | null; unit: object | null },
  save: undefined as unknown as (input: never) => Promise<{ id: string; seqNumber: number }>,
}))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useNavigate: () => navigate,
}))
vi.mock('#/lib/auth-client', () => ({
  authClient: { useSession: () => ({ data: account.session, isPending: account.sessionPending }), getSession: account.getSession },
}))
vi.mock('#/integrations/trpc/react', () => ({
  useTRPC: () => ({ billing: { getUsage: { queryOptions: () => ({ of: 'usage' }) } }, instantInvoice: { save: { mutationOptions: () => ({}) }, nextNumber: { queryOptions: () => ({ of: 'number' }) } },
    zatca: { status: { queryOptions: () => ({ of: 'zatca' }) } } }),
}))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ fetchQuery: account.fetchZatca }),
  useMutation: () => ({ mutateAsync: (input: unknown) => account.save(input as never), isPending: false }),
  useQuery: ({ of }: { of: string }) => ({ data: of === 'usage' ? undefined : of === 'zatca' ? account.zatca : account.nextNumber, isLoading: of === 'zatca' && account.zatcaLoading }),
}))
vi.mock('#/components/instant-invoice/AuthGateDialog', () => ({
  AuthGateDialog: ({ open, onSuccess }: { open: boolean; onSuccess: () => void }) =>
    open ? <div role="dialog">auth<button onClick={onSuccess}>finish login</button></div> : null,
}))

const downloadInvoicePdf = vi.fn()
vi.mock('#/lib/instant-invoice/invoice-pdf', async (importOriginal) => {
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports -- vi.mock factory
  const actual = await importOriginal<typeof import('#/lib/instant-invoice/invoice-pdf')>()
  return {
    ...actual,
    downloadInvoicePdf: (...args: unknown[]) => downloadInvoicePdf(...args),
  }
})
const track = vi.fn()
vi.mock('#/lib/analytics/track', () => ({ track: (...args: unknown[]) => track(...args) }))

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
)

const { InstantInvoiceTool } = await import('./InstantInvoiceTool')

const TYPE_KEY = 'qaftr:sa-invoice-type'
const BUSINESS_KEY = 'qaftr:my-business'

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  downloadInvoicePdf.mockReset()
  downloadInvoicePdf.mockResolvedValue(undefined)
  track.mockReset()
  navigate.mockReset()
  account.session = null
  account.sessionPending = false
  account.getSession.mockReset()
  account.fetchZatca.mockReset()
  account.nextNumber = undefined
  account.zatca = undefined
  account.zatcaLoading = false
  account.save = vi.fn(async (input: { seqNumber: number }) => ({ id: 'inv_1', seqNumber: input.seqNumber }))
})
afterEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})

async function renderEn(type: 'Company' | 'Consumer' = 'Consumer') {
  const view = renderWithRouter(<InstantInvoiceTool lang="en" />)
  fireEvent.click(await screen.findByRole('radio', { name: type }))
  return view
}

const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })
const value = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value

function type(label: string, text: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value: text } })
}

function fillSellerAndLine() {
  type('Trade name', 'Qaftr Trading')
  type('VAT number', '300000000000003')
  type('Address', 'Riyadh, Olaya')
  type('Item 1: Description', 'Supply')
  type('Item 1: Unit price', '100')
}

function fillBuyer() {
  type('Buyer name', 'Horizon Co.')
  type('Buyer address', 'Jeddah')
  type('Buyer VAT number', '310123456700003')
}

function clickDownload() {
  fireEvent.click(screen.getAllByRole('button', { name: 'Download PDF' })[0]!)
}

async function downloaded(times = 1) {
  await waitFor(() => expect(downloadInvoicePdf).toHaveBeenCalledTimes(times))
  return downloadInvoicePdf.mock.calls[times - 1]![0] as InvoiceForPdf
}

describe('typing on the invoice', () => {
  it('is one sheet with labelled fields, in English and Arabic', async () => {
    const { unmount } = await renderEn()
    const sheet = screen.getByRole('group', { name: 'Your invoice' })
    for (const label of ['Trade name', 'VAT number', 'Address', 'Invoice number', 'Item 1: Description', 'Item 1: Qty', 'Item 1: Unit price']) {
      expect(within(sheet).getByLabelText(label)).toBeTruthy()
    }
    unmount()
    renderWithRouter(<InstantInvoiceTool lang="ar" />)
    expect(await screen.findByLabelText('الاسم التجاري')).toBeTruthy()
    expect(screen.getByLabelText('بند ١: الوصف')).toBeTruthy()
    expect(screen.getByLabelText('بند ١: الكمية')).toBeTruthy()
    expect(screen.getByLabelText('بند ١: سعر الوحدة')).toBeTruthy()
  })

  it('updates the line, VAT and totals while typing, before the line has a description', async () => {
    await renderEn('Company')
    type('Item 1: Unit price', '850')
    type('Item 1: Qty', '4')
    expect(screen.getByText('Unit price excl. VAT')).toBeTruthy()
    expect(screen.getByText('VAT 15%')).toBeTruthy()
    expect(screen.getByTestId('line-vat').textContent).toBe('510.00')
    expect(screen.getByTestId('line-total').textContent).toBe('3,910.00')
    expect(screen.getByTestId('sheet-total').textContent).toContain('3,910.00')
  })

  it('keeps letters out of quantity and price', async () => {
    await renderEn()
    type('Item 1: Unit price', '12a0')
    expect(value('Item 1: Unit price')).toBe('120')
  })

  it('adds a line from the last price with Enter and moves to it; removes a line', async () => {
    await renderEn()
    fireEvent.keyDown(screen.getByLabelText('Item 1: Unit price'), { key: 'Enter' })
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Item 2: Description')))
    fireEvent.click(screen.getByRole('button', { name: 'Remove: Item 2' }))
    expect(screen.queryByLabelText('Item 2: Description')).toBeNull()
    expect(document.activeElement).toBe(screen.getByLabelText('Item 1: Description'))
  })

  it('shows the QR code only when every required field is filled', async () => {
    await renderEn()
    expect(screen.queryByRole('img', { name: 'QR code' })).toBeNull()
    fillSellerAndLine()
    expect(screen.getByRole('img', { name: 'QR code' })).toBeTruthy()
  })
})

describe('company or consumer', () => {
  it('starts as a company tax invoice and names the type on the sheet', async () => {
    renderWithRouter(<InstantInvoiceTool lang="en" />)
    expect((await screen.findByRole<HTMLInputElement>('radio', { name: 'Company' })).checked).toBe(true)
    expect(screen.getByText('Tax Invoice')).toBeTruthy()
    expect(screen.getByLabelText('Buyer VAT number')).toBeTruthy()
  })

  it('hides the buyer for a consumer and remembers the choice', async () => {
    await renderEn('Consumer')
    expect(radio('Consumer').checked).toBe(true)
    expect(screen.getByText('Simplified Tax Invoice')).toBeTruthy()
    expect(screen.queryByLabelText('Buyer VAT number')).toBeNull()
    expect(screen.queryByLabelText('Buyer address')).toBeNull()
    expect(localStorage.getItem(TYPE_KEY)).toBe('simplified')
  })

  it('never prints buyer details the visitor can no longer see', async () => {
    await renderEn('Company')
    fillBuyer()
    fireEvent.click(radio('Consumer'))
    fillSellerAndLine()
    expect(value('Buyer name (optional)')).toBe('Horizon Co.')
    clickDownload()
    const invoice = await downloaded()
    expect(invoice.invoiceType).toBe('simplified')
    expect(invoice.client).toMatchObject({ name: 'Horizon Co.', vatNumber: null, address: null })
    fireEvent.click(radio('Company'))
    expect(value('Buyer VAT number')).toBe('310123456700003')
  })

  it('downloads a consumer invoice without any buyer, or with just a name', async () => {
    await renderEn('Consumer')
    fillSellerAndLine()
    clickDownload()
    expect((await downloaded()).client).toBeNull()
    expect(track).toHaveBeenCalledWith('invoice_pdf_download', expect.objectContaining({ invoice_type: 'simplified' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add buyer name' }))
    type('Buyer name (optional)', 'Sara')
    clickDownload()
    expect((await downloaded(2)).client?.name).toBe('Sara')
  })
})

describe('missing details', () => {
  it('lists what is left and jumps to a field from the list', async () => {
    await renderEn('Company')
    fillSellerAndLine()
    const left = screen.getByTestId('fields-left')
    expect(left.textContent).toMatch(/Buyer name.*Buyer VAT number.*Buyer address/)
    fireEvent.click(within(left).getByRole('button', { name: 'Buyer address' }))
    expect(document.activeElement).toBe(screen.getByLabelText('Buyer address'))
    fillBuyer()
    expect(screen.queryByTestId('fields-left')).toBeNull()
  })

  it('Download goes to the first missing field and says what is wrong', async () => {
    await renderEn('Company')
    fillSellerAndLine()
    type('Buyer name', 'Horizon Co.')
    type('Buyer address', 'Jeddah')
    clickDownload()
    expect(await screen.findByText('Enter the buyer VAT number')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Buyer VAT number')))
    expect(downloadInvoicePdf).not.toHaveBeenCalled()
  })

  it('focuses the exact line field that is missing', async () => {
    await renderEn()
    fillSellerAndLine()
    type('Item 1: Unit price', '')
    clickDownload()
    expect(await screen.findByText('Enter item price')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText('Item 1: Unit price'))
  })

  it('checks a VAT number when the visitor leaves the field', async () => {
    await renderEn()
    fireEvent.blur(screen.getByLabelText('VAT number'))
    expect(screen.queryByText(/must be 15 digits/)).toBeNull()
    type('VAT number', '123')
    fireEvent.blur(screen.getByLabelText('VAT number'))
    expect(screen.getByText('The VAT number must be 15 digits, starting and ending with 3')).toBeTruthy()
  })
})

describe('amounts that would be read wrongly', () => {
  it.each([
    ['Item 1: Unit price', '12,50'],
    ['Item 1: Unit price', '-5'],
    ['Item 1: Qty', '1,5'],
  ])('%s %s is marked on leaving the field and blocks Download', async (label, text) => {
    await renderEn()
    fillSellerAndLine()
    type(label, text)
    fireEvent.blur(screen.getByLabelText(label))
    expect(screen.getByText('Write the number like 1,500.50')).toBeTruthy()
    expect(screen.queryByRole('img', { name: 'QR code' })).toBeNull()
    expect(screen.getByTestId('fields-left').textContent).toContain('Item and price')
    clickDownload()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(label)))
    expect(downloadInvoicePdf).not.toHaveBeenCalled()
  })

  it('accepts thousands separators and Arabic digits', async () => {
    await renderEn()
    fillSellerAndLine()
    type('Item 1: Unit price', '1,500.50')
    type('Item 1: Qty', '٢')
    clickDownload()
    expect((await downloaded()).subtotal).toBe('3001.00')
  })
})

describe('optional details', () => {
  it('adds a supply date, due date and note to the PDF', async () => {
    await renderEn('Company')
    fillSellerAndLine()
    fillBuyer()
    type('Due date (optional)', '2099-02-01')
    fireEvent.click(screen.getByRole('button', { name: 'Add supply date' }))
    expect(document.activeElement).toBe(screen.getByLabelText('Supply date (optional)'))
    type('Supply date (optional)', '2020-01-15')
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }))
    type('Notes (optional)', 'Thank you')
    clickDownload()
    expect(await downloaded()).toMatchObject({ supplyDate: '2020-01-15', dueDate: '2099-02-01', notes: 'Thank you' })
  })

  it('warns, without blocking, when the supply date is after today', async () => {
    await renderEn()
    fillSellerAndLine()
    fireEvent.click(screen.getByRole('button', { name: 'Add supply date' }))
    type('Supply date (optional)', '2099-01-01')
    expect(screen.getByText('The supply date is after the issue date (today). Check it is correct.')).toBeTruthy()
    clickDownload()
    await downloaded()
  })
})

describe('invoice number', () => {
  it('prints the number on the sheet, and the same one when downloaded again', async () => {
    await renderEn()
    fillSellerAndLine()
    expect(value('Invoice number')).toBe('001')
    type('Invoice number', '214')
    clickDownload()
    expect((await downloaded()).seqNumber).toBe(214)
    clickDownload()
    expect((await downloaded(2)).seqNumber).toBe(214)
  })

  it('goes back to a real number when left empty or zero', async () => {
    await renderEn()
    type('Invoice number', '')
    fireEvent.blur(screen.getByLabelText('Invoice number'))
    expect(value('Invoice number')).toBe('001')
  })
})

describe('an invoice that has been sent', () => {
  it('keeps its number and date when corrected, and offers a new invoice until used', async () => {
    const { unmount } = await renderEn()
    fillSellerAndLine()
    expect(screen.queryByRole('button', { name: 'New invoice' })).toBeNull()
    clickDownload()
    const first = await downloaded()
    type('Item 1: Unit price', '200')
    expect(screen.queryByRole('region', { name: 'Invoice downloaded' })).toBeNull()
    expect(screen.getByText(/This invoice has been downloaded or shared/)).toBeTruthy()
    clickDownload()
    const second = await downloaded(2)
    expect([second.seqNumber, second.issueDate]).toEqual([first.seqNumber, first.issueDate])

    // Still offered after a reload.
    unmount()
    renderWithRouter(<InstantInvoiceTool lang="en" />)
    fireEvent.click(await screen.findByRole('button', { name: 'New invoice' }))
    expect(value('Invoice number')).toBe('002')
    expect(screen.queryByText(/has been downloaded or shared/)).toBeNull()
    fillSellerAndLine()
    clickDownload()
    expect((await downloaded(3)).seqNumber).toBe(2)
  })
})

describe('saving to the account', () => {
  it('after signing up, saves what was on the PDF: number, date, buyer address and due date', async () => {
    const view = await renderEn('Company')
    fillSellerAndLine()
    fillBuyer()
    type('Due date (optional)', '2099-02-01')
    type('Invoice number', '214')
    clickDownload()
    const pdf = await downloaded()
    fireEvent.click(await screen.findByRole('button', { name: 'Create a free account' }))
    // The page is loaded again, now signed in.
    view.unmount()
    account.session = { user: { id: 'u1' } }
    renderWithRouter(<InstantInvoiceTool lang="en" />)
    await waitFor(() => expect(account.save).toHaveBeenCalledTimes(1))
    expect(account.save).toHaveBeenCalledWith(
      expect.objectContaining({
        seqNumber: 214,
        issueDate: (pdf.issueDate as Date).toISOString(),
        clientName: 'Horizon Co.',
        clientAddress: 'Jeddah',
        dueDate: '2099-02-01',
        total: '115.00',
      }),
    )
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ search: { lang: 'en', saved: 1 } })),
    )
  })

  it('says so when the account had to give a different number than the PDF', async () => {
    account.session = { user: { id: 'u1' } }
    account.save = vi.fn(async () => ({ id: 'inv_1', seqNumber: 11 }))
    await renderEn()
    fillSellerAndLine()
    clickDownload()
    await downloaded()
    fireEvent.click(await screen.findByRole('button', { name: 'Save to my invoices' }))
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ search: { lang: 'en', saved: 1, pdf: 1 } })),
    )
  })

  it('starts a signed-in user at the next number of their account', async () => {
    account.session = { user: { id: 'u1' } }
    account.nextNumber = 12
    await renderEn()
    expect(value('Invoice number')).toBe('012')
  })
})

describe('after the download', () => {
  it('offers an account only then, and queues the invoice for saving', async () => {
    await renderEn('Company')
    fillSellerAndLine()
    fillBuyer()
    expect(screen.queryByRole('button', { name: /free account/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull()
    clickDownload()
    await downloaded()
    expect(track).toHaveBeenCalledWith('invoice_pdf_download', expect.objectContaining({ invoice_type: 'full' }))
    const result = await screen.findByRole('region', { name: 'Invoice downloaded' })
    fireEvent.click(within(result).getByRole('button', { name: 'Create a free account' }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(track).toHaveBeenCalledWith('cta_click', { cta: 'sign_up_after_download', cta_location: 'invoice_result' })
    // The signed-in effect takes the queued save; finishing must not queue another.
    sessionStorage.clear()
    fireEvent.click(screen.getByRole('button', { name: 'finish login' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(Object.keys(sessionStorage).filter((key) => /pending/i.test(key))).toEqual([])
  })

  it('starts the next invoice with the same business and the next number', async () => {
    await renderEn('Company')
    fillSellerAndLine()
    fillBuyer()
    clickDownload()
    const result = await screen.findByRole('region', { name: 'Invoice downloaded' })
    fireEvent.click(within(result).getByRole('button', { name: 'New invoice' }))
    expect(value('Trade name')).toBe('Qaftr Trading')
    expect(value('Invoice number')).toBe('002')
    expect(value('Buyer name')).toBe('')
    expect(value('Item 1: Unit price')).toBe('')
    expect(screen.queryByRole('region', { name: 'Invoice downloaded' })).toBeNull()
  })

  it('WhatsApp: counts a share only when it opens, then says to attach the PDF', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    await renderEn()
    const whatsapp = () => screen.getAllByRole('button', { name: /whatsapp/i })[0]!
    fireEvent.click(whatsapp())
    expect(track).not.toHaveBeenCalledWith('whatsapp_share', expect.anything())
    fillSellerAndLine()
    fireEvent.click(whatsapp())
    expect(track).toHaveBeenCalledWith('whatsapp_share', { tool: 'home_instant' })
    expect(await screen.findByRole('region', { name: 'WhatsApp message ready' })).toBeTruthy()
    open.mockRestore()
  })
})

describe('business details on this device', () => {
  it('are kept after a download, not while typing', async () => {
    await renderEn()
    fillSellerAndLine()
    expect(localStorage.getItem(BUSINESS_KEY)).toBeNull()
    clickDownload()
    await downloaded()
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(BUSINESS_KEY)!)).toEqual({
        sellerName: 'Qaftr Trading',
        sellerVat: '300000000000003',
        sellerAddress: 'Riyadh, Olaya',
        lastNumber: 1,
      }),
    )
  })

  it('fill the next visit and can be cleared', async () => {
    localStorage.setItem(
      BUSINESS_KEY,
      JSON.stringify({ sellerName: 'Najd', sellerVat: '300000000000003', sellerAddress: 'Riyadh', lastNumber: 7 }),
    )
    await renderEn()
    expect(value('Trade name')).toBe('Najd')
    expect(value('Invoice number')).toBe('008')
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(value('Trade name')).toBe('')
    expect(value('Invoice number')).toBe('001')
    expect(localStorage.getItem(BUSINESS_KEY)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull()
  })
})

describe('mobile action bar', () => {
  it('has the total and Download, above the consent banner', async () => {
    await renderEn()
    fillSellerAndLine()
    const bar = screen.getByRole('region', { name: 'Invoice actions' })
    expect(bar.textContent).toMatch(/115\.00/)
    expect(bar.style.bottom).toBe('var(--qaftr-consent-offset, 0px)')
    fireEvent.click(within(bar).getByRole('button', { name: 'Download PDF' }))
    await downloaded()
  })
})

describe('a business connected to ZATCA', () => {
  const buttons = (name: string) => screen.getAllByRole<HTMLButtonElement>('button', { name })
  const held = () => [...buttons('Download PDF'), ...buttons('WhatsApp')].map((b) => b.disabled)
  beforeEach(() => {
    account.session = { user: { id: 'u' } }
  })

  it('does not hand out a tax invoice before ZATCA clears it, on any button', async () => {
    account.zatca = { env: 'production', unit: {} }
    await renderEn('Company')
    expect(held().length).toBeGreaterThan(2)
    expect(held().every(Boolean)).toBe(true)
    expect(screen.getByText(/once it is saved and ZATCA has cleared it/)).toBeTruthy()
    expect(buttons('Save invoice')[0]!.disabled).toBe(false)
    fireEvent.click(radio('Consumer'))
    expect(held().some(Boolean)).toBe(false)
  })

  it('waits while the connection is being looked up, without saying why, and only for a company', async () => {
    account.zatcaLoading = true
    await renderEn('Company')
    expect(held().every(Boolean)).toBe(true)
    expect(screen.queryByText(/ZATCA has cleared it/)).toBeNull()
    expect(buttons('Save invoice')[0]!.disabled).toBe(false)
    fireEvent.click(radio('Consumer'))
    expect(held().some(Boolean)).toBe(false)
  })

  describe('while the page does not know yet who is signed in', () => {
    const live = { env: 'production', unit: {} }
    beforeEach(() => {
      account.session = null
      account.sessionPending = true
    })
    const press = async (kind: 'Company' | 'Consumer', name: string) => {
      await renderEn(kind)
      fillSellerAndLine()
      if (kind === 'Company') fillBuyer()
      fireEvent.click(buttons(name)[0]!)
    }

    it.each(['Download PDF', 'WhatsApp'])('%s finds out first, and holds the invoice', async (name) => {
      const open = vi.spyOn(window, 'open').mockReturnValue(null)
      account.getSession.mockResolvedValue({ data: { user: { id: 'u' } } })
      account.fetchZatca.mockResolvedValue(live)
      await press('Company', name)
      expect(await screen.findByText(/once it is saved and ZATCA has cleared it/)).toBeTruthy()
      expect(downloadInvoicePdf).not.toHaveBeenCalled()
      expect(open).not.toHaveBeenCalled()
      open.mockRestore()
    })

    it('downloads for a visitor, and when the lookup fails', async () => {
      account.getSession.mockResolvedValueOnce({ data: null })
      await press('Company', 'Download PDF')
      await downloaded()
      expect(account.fetchZatca).not.toHaveBeenCalled()
      await waitFor(() => expect(buttons('Download PDF')[0]!.disabled).toBe(false))
      account.getSession.mockRejectedValueOnce(new Error('offline'))
      clickDownload()
      await downloaded(2)
    })

    it('does not look anything up for a consumer invoice', async () => {
      await press('Consumer', 'Download PDF')
      await downloaded()
      expect(account.getSession).not.toHaveBeenCalled()
    })
  })

  it('never waits for a signed-out visitor', async () => {
    account.session = null
    account.zatcaLoading = true
    await renderEn('Company')
    expect(held().some(Boolean)).toBe(false)
  })

  it('holds nothing for a test connection, no connection, or with the feature off', async () => {
    for (const zatca of [{ env: 'sandbox', unit: {} }, { env: 'simulation', unit: {} }, { env: 'production', unit: null }, { env: null, unit: null }, undefined]) {
      account.zatca = zatca
      const { unmount } = await renderEn('Company')
      expect(held().some(Boolean), JSON.stringify(zatca)).toBe(false)
      expect(screen.queryByText(/ZATCA has cleared it/)).toBeNull()
      unmount()
    }
  })
})

describe('a price with more than two decimals', () => {
  it('is marked on leaving the field, kept as typed, and not printed', async () => {
    await renderEn()
    fillSellerAndLine()
    type('Item 1: Unit price', '0.125')
    fireEvent.blur(screen.getByLabelText('Item 1: Unit price'))
    expect(screen.getByText(/at most 2 decimals/)).toBeTruthy()
    expect(value('Item 1: Unit price')).toBe('0.125')
    clickDownload()
    expect(downloadInvoicePdf).not.toHaveBeenCalled()
    type('Item 1: Unit price', '0.12')
    expect(screen.queryByText(/at most 2 decimals/)).toBeNull()
    clickDownload()
    await downloaded()
  })
})
