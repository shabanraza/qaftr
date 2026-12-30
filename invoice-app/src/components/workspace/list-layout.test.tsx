// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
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
