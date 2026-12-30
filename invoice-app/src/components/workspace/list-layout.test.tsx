// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { DocumentPage } from './DocumentActions'
import { DocumentView } from './DocumentView'
import { ListTable, WorkspacePage } from './WorkspaceList'

afterEach(cleanup)

/** Invoices, Quotes, Customers and Reports look like the dashboard because they are built from its parts. */
describe('one layout for the dashboard and the lists', () => {
  it.each([
    'components/workspace/MoneyDeskDashboard.tsx',
    'components/workspace/AccountantPacketView.tsx',
    'routes/workspace/invoices/index.tsx',
    'routes/workspace/quotes/index.tsx',
    'routes/workspace/clients.tsx',
  ])('%s', (file) => {
    const source = readFileSync(`src/${file}`, 'utf8')
    for (const part of ['<WorkspacePage', '<StatStrip', '<ListTable']) expect(source).toContain(part)
    expect(source).not.toMatch(/<table|<thead/)
  })

  // Saved documents, forms and settings: the same space at the sides, never their own.
  it.each([
    'components/workspace/DocumentActions.tsx',
    'components/workspace/DocumentState.tsx',
    'components/workspace/WorkspaceInvoiceEditor.tsx',
    'components/workspace/WorkspaceQuoteForm.tsx',
    'components/workspace/FirmClientsList.tsx',
    'routes/workspace/business.tsx',
    'routes/workspace/billing.tsx',
    'routes/workspace/new-invoice.tsx',
  ])('%s has the same space', (file) => {
    const source = readFileSync(`src/${file}`, 'utf8')
    expect(source).toContain('<WorkspacePage')
    expect(source).not.toMatch(/["' ](lg:)?p[xse]?-5["' ]/)
  })

  it('shows a saved document in the same space, with the same table, above a bar in line with it', () => {
    render(
      <DocumentPage lang="en" actions={<button type="button">Download PDF</button>}>
        <DocumentView
          lang="en"
          status={null}
          type="Quote"
          seller={{ name: 'Najd Est.' }}
          customer={{ name: 'Horizon' }}
          issueDate="2026-12-30T10:00:00.000Z"
          total="115.00"
          items={[{ id: '1', description: 'Service', qty: '1', unitPrice: '100.00', lineTotal: '100.00' }]}
          subtotal="100.00"
          vatAmount="15.00"
        />
      </DocumentPage>,
    )
    const table = screen.getByRole('table')
    expect(table.closest('[data-testid=workspace-page]')).not.toBeNull()
    expect(table.className).toContain('first-child]:ps-0')
    expect(screen.getByRole('group', { name: 'Actions' }).className).toMatch(/px-4 py-3 sm:px-6 lg:px-8/)
  })

  it('has space on both sides, and a table whose text lines up with the cards', () => {
    render(
      <WorkspacePage>
        <ListTable head={<th>Invoice</th>}>
          <tr>
            <td>INV-001</td>
          </tr>
        </ListTable>
      </WorkspacePage>,
    )
    const table = screen.getByRole('table')
    expect(table.closest('[data-testid=workspace-page]')!.className).toMatch(/p-4 sm:p-6 lg:px-8/)
    expect(table.className).toContain('first-child]:ps-0')
    expect(table.className).toContain('last-child]:pe-0')
    expect(screen.getByRole('columnheader').textContent).toBe('Invoice')
  })
})
