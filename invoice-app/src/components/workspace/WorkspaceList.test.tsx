// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ClickableRow, ListToolbar } from './WorkspaceList'

afterEach(cleanup)

describe('ListToolbar', () => {
  it('searches, and filters by status with a count on each', () => {
    const onSearch = vi.fn()
    const onStatus = vi.fn()
    render(
      <ListToolbar
        lang="en"
        search=""
        onSearch={onSearch}
        status="all"
        onStatus={onStatus}
        statuses={[
          { id: 'all', label: 'All', count: 3 },
          { id: 'paid', label: 'Paid', count: 1 },
        ]}
      />,
    )
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'noor' } })
    expect(onSearch).toHaveBeenCalledWith('noor')
    expect(screen.getByRole('button', { name: 'All 3' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Paid 1' }))
    expect(onStatus).toHaveBeenCalledWith('paid')
  })
})

describe('ClickableRow', () => {
  it('opens on a click anywhere except on its own buttons and links', () => {
    const onOpen = vi.fn()
    render(
      <table>
        <tbody>
          <ClickableRow onOpen={onOpen}>
            <td>Customer</td>
            <td>
              <button>Delete</button>
            </td>
          </ClickableRow>
        </tbody>
      </table>,
    )
    fireEvent.click(screen.getByText('Delete'))
    expect(onOpen).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Customer'))
    expect(onOpen).toHaveBeenCalledOnce()
  })
})
