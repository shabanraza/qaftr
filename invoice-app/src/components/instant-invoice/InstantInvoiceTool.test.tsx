import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithRouter } from '#/test/render-with-router'
import type { InvoiceForPdf } from '#/lib/instant-invoice/invoice-pdf'

vi.mock('#/lib/auth-client', () => ({
  authClient: { useSession: () => ({ data: null }), getSession: vi.fn() },
}))
vi.mock('#/integrations/trpc/react', () => ({
  useTRPC: () => ({ instantInvoice: { save: { mutationOptions: () => ({}) } } }),
}))
vi.mock('@tanstack/react-query', () => ({
  useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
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
