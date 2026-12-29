import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { WorkspaceLayout, WorkspaceShell } from './WorkspaceShell'
import { FormSection } from './FormSection'

vi.mock('#/integrations/trpc/react', () => ({ useTRPC: () => ({ seat: { clients: { queryOptions: () => ({}) } } }) }))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: [] }), useQueryClient: () => ({}) }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search: _search, ...props }: { children: React.ReactNode; to: string; search?: unknown }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: '/workspace' }, status: 'idle' }),
}))
vi.mock('#/lib/auth-client', () => ({ authClient: {} }))

const setWidth = (width: number) => {
  window.innerWidth = width
  window.matchMedia = vi.fn().mockReturnValue({ matches: width < 768, addEventListener: vi.fn(), removeEventListener: vi.fn() })
}

describe('WorkspaceLayout', () => {
  beforeEach(() => {
    document.cookie = 'sidebar_state=; path=/; max-age=0'
    setWidth(1280)
  })

  it('shrinks to icons and stays that way on the next visit', () => {
    const first = render(<WorkspaceLayout lang="en">body</WorkspaceLayout>)
    // The second one is the phone row, hidden by CSS at this width.
    fireEvent.click(screen.getAllByRole('button', { name: 'Show or hide the menu' })[0]!)
    expect(screen.getByRole('complementary').closest('[data-state]')?.getAttribute('data-state')).toBe('collapsed')
    expect(screen.getByRole('link', { name: 'Invoices' })).toBeTruthy()
    first.unmount()
    render(<WorkspaceLayout lang="en">body</WorkspaceLayout>)
    expect(screen.getByRole('complementary').closest('[data-state]')?.getAttribute('data-state')).toBe('collapsed')
  })

  it('sits on the right in Arabic', () => {
    render(<WorkspaceLayout lang="ar">body</WorkspaceLayout>)
    expect(screen.getByRole('complementary').closest('[data-side]')?.getAttribute('data-side')).toBe('right')
  })

  it('opens the menu in a drawer on phones', () => {
    setWidth(375)
    render(<WorkspaceLayout lang="en">body</WorkspaceLayout>)
    expect(screen.queryByRole('link', { name: 'Invoices' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show or hide the menu' }))
    expect(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('link', { name: 'Invoices' })).toBeTruthy()
  })

  it('has no top bar: the logo, New, menu and Sign out are in the sidebar, in that order', () => {
    render(<WorkspaceLayout lang="en">body</WorkspaceLayout>)
    const sidebar = screen.getByRole('complementary')
    const names = [...sidebar.querySelectorAll('a, button')].map((el) => el.getAttribute('aria-label') ?? el.textContent)
    expect(names[0]).toBe('Qaftr — Home')
    expect(names[2]).toBe('New')
    expect(names.at(-1)).toBe('Sign out')
    expect(within(sidebar).getByRole('navigation', { name: 'Menu' })).toBeTruthy()
  })
})

describe('WorkspaceShell', () => {
  it('names the page for screen readers only, without a header bar', () => {
    const { container } = render(<WorkspaceShell lang="en" title="Customers">body</WorkspaceShell>)
    expect(screen.getByRole('heading', { name: 'Customers' }).className).toBe('sr-only')
    expect(container.querySelector('[data-slot="page-toolbar"]')).toBeNull()
  })

  it('shows a document number next to its actions', () => {
    render(<WorkspaceShell lang="en" title="INV-005" showTitle actions={<button>PDF</button>}>body</WorkspaceShell>)
    expect(screen.getByRole('heading', { name: 'INV-005' }).className).not.toContain('sr-only')
    expect(screen.getByRole('button', { name: 'PDF' })).toBeTruthy()
  })
})

describe('FormSection', () => {
  it('can be named without showing a heading', () => {
    render(<FormSection label="National address">fields</FormSection>)
    expect(screen.getByRole('region', { name: 'National address' })).toBeTruthy()
    expect(screen.queryByRole('heading')).toBeNull()
  })
})
