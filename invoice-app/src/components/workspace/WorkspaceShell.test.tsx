import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { SidebarProvider } from '#/components/ui/sidebar'
import { WorkspaceLayout, WorkspaceShell } from './WorkspaceShell'
import { FormSection } from './FormSection'

const steps = vi.hoisted(() => [] as string[])
vi.mock('#/integrations/trpc/react', () => ({ useTRPC: () => ({ seat: { clients: { queryOptions: () => ({}) } } }) }))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: [] }), useQueryClient: () => ({ removeQueries: () => {}, clear: () => {} }) }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search: _search, ...props }: { children: React.ReactNode; to: string; search?: unknown }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => async ({ to }: { to: string }) => void steps.push(`go ${to}`),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: '/workspace' }, status: 'idle' }),
}))
vi.mock('#/lib/auth-client', () => ({ authClient: { signOut: async () => void steps.push('sign out') } }))

const setWidth = (width: number) => {
  window.innerWidth = width
  window.matchMedia = vi.fn().mockReturnValue({ matches: width < 768, addEventListener: vi.fn(), removeEventListener: vi.fn() })
}

const renderLayout = (lang: 'ar' | 'en') =>
  render(
    <WorkspaceLayout lang={lang}>
      <WorkspaceShell lang={lang} title="Page">body</WorkspaceShell>
    </WorkspaceLayout>,
  )

describe('WorkspaceLayout', () => {
  beforeEach(() => {
    document.cookie = 'sidebar_state=; path=/; max-age=0'
    setWidth(1280)
  })

  it('shrinks to icons and stays that way on the next visit', () => {
    const first = renderLayout('en')
    fireEvent.click(screen.getByRole('button', { name: 'Show or hide the menu' }))
    expect(screen.getByRole('complementary').closest('[data-state]')?.getAttribute('data-state')).toBe('collapsed')
    expect(screen.getByRole('link', { name: 'Invoices' })).toBeTruthy()
    first.unmount()
    renderLayout('en')
    expect(screen.getByRole('complementary').closest('[data-state]')?.getAttribute('data-state')).toBe('collapsed')
  })

  it('sits on the right in Arabic', () => {
    renderLayout('ar')
    expect(screen.getByRole('complementary').closest('[data-side]')?.getAttribute('data-side')).toBe('right')
  })

  it('opens the menu in a drawer on phones', () => {
    setWidth(375)
    renderLayout('en')
    expect(screen.queryByRole('link', { name: 'Invoices' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show or hide the menu' }))
    expect(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('link', { name: 'Invoices' })).toBeTruthy()
    // Focus must not start on Sign out, and one Escape is enough.
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Menu' }))
    // Also when it is the page already open, where the address does not change.
    fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }))
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull()
  })

  it('holds the logo on top, the menu, and Sign out at the bottom', () => {
    renderLayout('en')
    const sidebar = screen.getByRole('complementary')
    const names = [...sidebar.querySelectorAll('a, button')].map((el) => el.getAttribute('aria-label') ?? el.textContent)
    expect(names.slice(0, 2)).toEqual(['Qaftr — Home', 'Dashboard'])
    expect(names.at(-1)).toBe('Sign out')
    expect(within(sidebar).getByRole('navigation', { name: 'Menu' })).toBeTruthy()
  })
})

describe('signing out', () => {
  it('leaves the private pages first, so the guard does not ask to sign in again', async () => {
    setWidth(1280)
    renderLayout('en')
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await vi.waitFor(() => expect(steps).toEqual(['go /', 'sign out']))
  })
})

describe('WorkspaceShell', () => {
  it('has one small header with the menu button, the page detail and its action', () => {
    setWidth(1280)
    render(
      <SidebarProvider>
        <WorkspaceShell lang="en" title="3 invoices" actions={<button>New invoice</button>}>body</WorkspaceShell>
      </SidebarProvider>,
    )
    const header = within(screen.getByRole('banner'))
    expect(header.getByRole('button', { name: 'Show or hide the menu' })).toBeTruthy()
    expect(header.getByRole('heading', { name: '3 invoices' }).className).not.toContain('sr-only')
    expect(header.getByRole('button', { name: 'New invoice' })).toBeTruthy()
  })
})

describe('breadcrumb', () => {
  it('shows the list a page belongs to, linked, before the page name', () => {
    setWidth(1280)
    render(
      <SidebarProvider>
        <WorkspaceShell lang="en" title="INV-007" parent={{ to: '/workspace/invoices', label: 'Invoices' }}>body</WorkspaceShell>
      </SidebarProvider>,
    )
    const trail = within(screen.getByRole('navigation', { name: 'Breadcrumb' }))
    expect(trail.getByRole('link', { name: 'Invoices' }).getAttribute('href')).toBe('/workspace/invoices')
    expect(trail.getByRole('heading', { name: 'INV-007' }).getAttribute('aria-current')).toBe('page')
  })

  it('is not shown on the list itself', () => {
    setWidth(1280)
    render(
      <SidebarProvider>
        <WorkspaceShell lang="en" title="3 invoices">body</WorkspaceShell>
      </SidebarProvider>,
    )
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull()
  })
})

describe('FormSection', () => {
  it('can be named without showing a heading', () => {
    render(<FormSection label="National address">fields</FormSection>)
    expect(screen.getByRole('region', { name: 'National address' })).toBeTruthy()
    expect(screen.queryByRole('heading')).toBeNull()
  })
})
