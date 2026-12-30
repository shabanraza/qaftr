import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { DocumentView } from './DocumentView'

const props = {
  status: { label: 'Unpaid', tone: 'text-orange-800' },
  type: 'Tax invoice',
  seller: { name: 'Acme', vatNumber: '300000000000003' },
  customer: { name: 'شركة النور' },
  issueDate: new Date('2026-12-10T09:00:00Z'),
  secondDate: { label: 'Due', value: new Date('2026-12-20T09:00:00Z') },
  total: '230.00',
  subtotal: '200.00',
  vatAmount: '30.00',
  items: [{ id: '1', description: 'Consulting', qty: '2.000', unitPrice: '100.00', lineTotal: '200.00' }],
}

describe('DocumentView', () => {
  it('shows the status, parties, dates and total', () => {
    render(<DocumentView lang="en" {...props} />)
    expect(screen.getByText('Unpaid')).toBeTruthy()
    expect(screen.getByText('Tax invoice')).toBeTruthy()
    expect(screen.getByText('Acme').tagName).toBe('BDI')
    expect(screen.getByText('شركة النور').tagName).toBe('BDI')
    expect(screen.getByText('10 Dec 2026')).toBeTruthy()
    expect(screen.getByText('20 Dec 2026')).toBeTruthy()
    expect(screen.getByTestId('document-total').textContent).toMatch(/230\.00/)
  })

  it('lists the lines under four columns, with qty × price for phones', () => {
    render(<DocumentView lang="en" {...props} />)
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['Description', 'Qty', 'Price', 'Total excl. VAT'])
    expect(within(table).getByText(/^2 × 100\.00/)).toBeTruthy()
  })

  it('shows the PO number only when there is one', () => {
    const { rerender } = render(<DocumentView lang="en" {...props} poNumber="PO-77" />)
    expect(screen.getByText('PO-77')).toBeTruthy()
    rerender(<DocumentView lang="en" {...props} poNumber={null} />)
    expect(screen.queryByText('PO number')).toBeNull()
  })

  it('uses Arabic digits for quantities in Arabic', () => {
    render(<DocumentView lang="ar" {...props} />)
    expect(screen.getByRole('table').textContent).not.toMatch(/[0-9]/)
  })

  it('shows notes and no badge only when given', () => {
    const { rerender } = render(<DocumentView lang="en" {...props} status={null} />)
    expect(screen.queryByText('Unpaid')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Notes' })).toBeNull()
    rerender(<DocumentView lang="en" {...props} notes="Net 10 days" />)
    expect(screen.getByRole('heading', { name: 'Notes' })).toBeTruthy()
    expect(screen.getByText('Net 10 days')).toBeTruthy()
  })
})

describe('DocumentView dates', () => {
  it('shows the date the user entered beside a different date on the invoice', () => {
    render(<DocumentView lang="en" {...props} issueDate="2026-12-30T09:00:00Z" enteredDate="2026-11-20T09:00:00Z" />)
    expect(screen.getByText('Issue date').nextElementSibling?.textContent).toBe('30 Dec 2026')
    expect(screen.getByText('Date you entered').nextElementSibling?.textContent).toBe('20 Nov 2026')
  })
  it('shows one date when they are the same', () => {
    render(<DocumentView lang="ar" {...props} enteredDate={null} />)
    expect(screen.queryByText('التاريخ الذي أدخلته')).toBeNull()
  })
})
