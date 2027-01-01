import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ZatcaInvoicePanel } from './ZatcaInvoicePanel'

const unsigned = { zatcaStatus: 'not_required', icv: null, zatcaSubtype: null, zatcaLastError: null }

describe('ZatcaInvoicePanel', () => {
  it('renders nothing when the business is not connected and the invoice was never sent', () => {
    const { container } = render(<ZatcaInvoicePanel lang="en" invoice={unsigned} connected={false} onIssue={vi.fn()} onRetry={vi.fn()} />)
    expect(container.textContent).toBe('')
  })

  it('sends an unsigned invoice to ZATCA', async () => {
    const onIssue = vi.fn(async () => undefined)
    render(<ZatcaInvoicePanel lang="en" invoice={unsigned} connected onIssue={onIssue} onRetry={vi.fn()} />)
    expect(screen.getByText(/Not sent to ZATCA yet/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Send to ZATCA/ }))
    await waitFor(() => expect(onIssue).toHaveBeenCalled())
  })

  it('does not offer to send a note that was only a test', () => {
    const { container } = render(
      <ZatcaInvoicePanel lang="en" invoice={{ ...unsigned, zatcaKind: 'credit-note', locked: true }} connected onIssue={vi.fn()} onRetry={vi.fn()} />,
    )
    expect(container.textContent).toBe('')
  })

  it('shows a cleared standard invoice with its counter and no actions', () => {
    render(
      <ZatcaInvoicePanel lang="en" invoice={{ ...unsigned, zatcaStatus: 'cleared', icv: 7, zatcaSubtype: 'standard' }} connected onIssue={vi.fn()} onRetry={vi.fn()} />,
    )
    expect(screen.getByText(/Cleared by ZATCA/)).toBeTruthy()
    expect(screen.getByText(/Tax invoice \(B2B\)/)).toBeTruthy()
    expect(screen.getByText('7')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('offers a retry when ZATCA could not be reached', async () => {
    const onRetry = vi.fn(async () => undefined)
    render(
      <ZatcaInvoicePanel
        lang="ar"
        invoice={{ ...unsigned, zatcaStatus: 'signed', icv: 3, zatcaSubtype: 'simplified', zatcaLastError: { codes: [], retryable: true, httpStatus: 0 } }}
        connected
        onIssue={vi.fn()}
        onRetry={onRetry}
      />,
    )
    expect(screen.getByText(/موقّعة وبانتظار الإرسال/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /إعادة الإرسال/ }))
    await waitFor(() => expect(onRetry).toHaveBeenCalled())
  })

  it('lists ZATCA error codes on a rejected invoice', () => {
    render(
      <ZatcaInvoicePanel
        lang="en"
        invoice={{ ...unsigned, zatcaStatus: 'rejected', icv: 4, zatcaSubtype: 'standard', zatcaLastError: { codes: ['BR-KSA-63'], retryable: false, httpStatus: 400 } }}
        connected
        onIssue={vi.fn()}
        onRetry={vi.fn()}
      />,
    )
    expect(screen.getByText(/Rejected by ZATCA/)).toBeTruthy()
    expect(screen.getByText(/BR-KSA-63/)).toBeTruthy()
  })

  it('explains why sending failed', async () => {
    const onIssue = vi.fn(async () => {
      throw new Error('BUYER_NOT_READY')
    })
    render(<ZatcaInvoicePanel lang="en" invoice={unsigned} connected onIssue={onIssue} onRetry={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Send to ZATCA/ }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/customer’s B2B details are incomplete/)
  })
})

describe('ZatcaInvoicePanel limits and refusals', () => {
  const base = { lang: 'en' as const, connected: true, onIssue: vi.fn(async () => undefined), onRetry: vi.fn(async () => undefined) }
  const rejected = {
    ...unsigned,
    zatcaStatus: 'rejected',
    icv: 4,
    zatcaLastError: { codes: ['BR-KSA-44'], messages: [{ code: 'BR-KSA-44', message: 'raw' }], retryable: false, httpStatus: 400 },
  }

  it('offers an upgrade instead of sending at the free limit', () => {
    render(<ZatcaInvoicePanel {...base} invoice={unsigned} allowance={{ used: 3, limit: 3 }} />)
    expect(screen.queryByRole('button', { name: /Send to ZATCA/ })).toBeNull()
    expect(screen.getByTestId('zatca-limit').textContent).toMatch(/3 invoices to ZATCA this month/)
    expect(screen.getByRole('link').getAttribute('href')).toBe('/workspace/billing?lang=en')
  })

  it('lets a refused invoice be corrected and sent again even at the limit, and says what is wrong', async () => {
    const onIssue = vi.fn(async () => undefined)
    render(<ZatcaInvoicePanel {...base} onIssue={onIssue} invoice={rejected} allowance={{ used: 3, limit: 3 }} />)
    expect(screen.getByText(/customer’s VAT number is wrong/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Correct and send again' }))
    await waitFor(() => expect(onIssue).toHaveBeenCalled())
  })

  it('does not offer to sign with an expired certificate, but still retries a signed invoice', () => {
    const { rerender } = render(<ZatcaInvoicePanel {...base} invoice={unsigned} problem="CERT_EXPIRED" />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText(/certificate has expired/)).toBeTruthy()
    rerender(<ZatcaInvoicePanel {...base} invoice={{ ...unsigned, zatcaStatus: 'signed', icv: 1 }} problem="CERT_EXPIRED" />)
    expect(screen.getByRole('button', { name: 'Retry sending' })).toBeTruthy()
  })

  it('warns not to hand over an uncleared tax invoice, and offers no XML yet', () => {
    render(<ZatcaInvoicePanel {...base} invoice={{ ...unsigned, zatcaStatus: 'pending_clearance', icv: 2 }} awaitingClearance onXml={vi.fn()} />)
    expect(screen.getByText(/before ZATCA clears it/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /XML/ })).toBeNull()
  })
})

describe('ZatcaInvoicePanel test results, totals and missing copies', () => {
  const base = { lang: 'en' as const, connected: true, onIssue: vi.fn(async () => undefined), onRetry: vi.fn(async () => undefined) }

  it('never says ZATCA cleared an invoice that went to its test environment', () => {
    render(<ZatcaInvoicePanel {...base} invoice={{ ...unsigned, zatcaStatus: 'cleared', icv: 1, zatcaTest: true }} />)
    expect(screen.getByText(/Test only: cleared in ZATCA’s test environment/)).toBeTruthy()
    expect(screen.queryByText(/^Cleared by ZATCA/)).toBeNull()
  })

  it('offers to correct a total rounded the old way, instead of a send that would fail', async () => {
    const onFixTotals = vi.fn(async () => undefined)
    render(<ZatcaInvoicePanel {...base} invoice={{ ...unsigned, zatcaLastError: { codes: ['INVOICE_TOTALS_MISMATCH'] } }} newTotal="SAR 115.12" onFixTotals={onFixTotals} />)
    expect(screen.queryByRole('button', { name: /Send to ZATCA/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Change the total to SAR 115.12' }))
    await waitFor(() => expect(onFixTotals).toHaveBeenCalled())
  })

  it('explains a total that cannot be corrected, instead of a send that would fail', () => {
    const { rerender } = render(<ZatcaInvoicePanel {...base} invoice={unsigned} totalsProblem="LINE_TOTALS_MISMATCH" />)
    expect(screen.getByText(/saved with 2 decimals/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Send to ZATCA|Change the total/ })).toBeNull()
    rerender(<ZatcaInvoicePanel {...base} invoice={{ ...unsigned, zatcaLastError: { codes: ['INVOICE_TOTALS_MISMATCH'] } }} totalsProblem="INVOICE_TOTALS_MISMATCH" />)
    expect(screen.getAllByText(/total of a paid invoice is not changed/)).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /Send to ZATCA|Change the total/ })).toBeNull()
  })

  it('says when an invoice was left out by the free limit, also after the month has changed', () => {
    render(<ZatcaInvoicePanel {...base} invoice={{ ...unsigned, zatcaStatus: 'draft', zatcaLastError: { codes: ['ZATCA_FREE_LIMIT'] } }} allowance={{ used: 0, limit: 3 }} />)
    expect(screen.getByText(/not sent because the free plan’s monthly limit/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Send to ZATCA/ })).toBeTruthy()
  })

  it('flags a cleared invoice without ZATCA’s copy, and shows why an XML download failed', async () => {
    const cleared = { ...unsigned, zatcaStatus: 'cleared', icv: 1 }
    const onXml = vi.fn(async () => {
      throw new Error('CLEARED_XML_MISSING')
    })
    const { rerender } = render(<ZatcaInvoicePanel {...base} invoice={cleared} onXml={onXml} />)
    fireEvent.click(screen.getByRole('button', { name: /XML/ }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/stamped copy/)
    rerender(<ZatcaInvoicePanel {...base} invoice={{ ...cleared, clearedXmlMissing: true }} onXml={onXml} />)
    expect(screen.queryByRole('button', { name: /XML/ })).toBeNull()
  })
})

describe('ZatcaInvoicePanel credit and debit notes', () => {
  const cleared = { zatcaStatus: 'cleared', icv: 7, zatcaSubtype: 'standard' as const, zatcaLastError: null }
  const originalLines = [{ description: 'Consulting', qty: '2', unitPrice: '100' }]

  it('opens the note form and issues a full credit note with a reason', async () => {
    const onNote = vi.fn(async () => undefined)
    render(<ZatcaInvoicePanel lang="en" invoice={cleared} connected onIssue={vi.fn()} onRetry={vi.fn()} onNote={onNote} originalLines={originalLines} />)
    fireEvent.click(screen.getByRole('button', { name: /Issue credit or debit note/ }))
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Goods returned' } })
    fireEvent.click(screen.getByRole('button', { name: /^Issue credit note$/ }))
    await waitFor(() => expect(onNote).toHaveBeenCalledWith({ kind: 'credit-note', reason: 'Goods returned' }))
  })

  it('does not offer a note on a note or an unsent invoice', () => {
    const { rerender } = render(<ZatcaInvoicePanel lang="en" invoice={unsigned} connected onIssue={vi.fn()} onRetry={vi.fn()} onNote={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /credit or debit note/ })).toBeNull()
    rerender(<ZatcaInvoicePanel lang="en" invoice={cleared} connected onIssue={vi.fn()} onRetry={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /credit or debit note/ })).toBeNull()
  })

  it('explains when the invoice is already fully credited', async () => {
    const onNote = vi.fn(async () => {
      throw new Error('CREDIT_EXCEEDS_INVOICE')
    })
    render(<ZatcaInvoicePanel lang="ar" invoice={cleared} connected onIssue={vi.fn()} onRetry={vi.fn()} onNote={onNote} originalLines={originalLines} />)
    fireEvent.click(screen.getByRole('button', { name: /إصدار إشعار دائن أو مدين/ }))
    fireEvent.change(screen.getByLabelText(/سبب/), { target: { value: 'مرتجع' } })
    fireEvent.click(screen.getByRole('button', { name: /^إصدار إشعار دائن$/ }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/تتجاوز/)
  })
})
