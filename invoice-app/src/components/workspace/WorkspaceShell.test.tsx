import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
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

describe('WorkspaceLayout', () => {
  it('has no top bar: the logo, New, menu and Sign out are in the sidebar, in that order', () => {
    render(<WorkspaceLayout lang="en">body</WorkspaceLayout>)
    expect(screen.queryByRole('banner')).toBeNull()
    const sidebar = screen.getByRole('complementary')
    const names = [...sidebar.querySelectorAll('a, button')].map((el) => el.getAttribute('aria-label') ?? el.textContent)
    expect(names[0]).toBe('Qaftr — Home')
    expect(names[1]).toBe('New')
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
