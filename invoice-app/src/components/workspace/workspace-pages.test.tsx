import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ComponentType, ReactNode } from 'react'
import { Route as Dashboard } from '#/routes/workspace/index'
import { Route as Reports } from '#/routes/workspace/accountant'
import { Route as Settings } from '#/routes/workspace/business'
import { Route as Billing } from '#/routes/workspace/billing'
import { Route as Firm } from '#/routes/workspace/firm/index'
import { Route as FirmClient } from '#/routes/workspace/firm/$businessId'

const state = vi.hoisted(() => ({ error: null as Error | null, refetch: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ lang: 'en' }), useParams: () => ({ businessId: 'b' }) }),
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}))
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: undefined, isLoading: false, isError: Boolean(state.error), error: state.error, refetch: state.refetch }),
  useMutation: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, error: null }),
  useQueryClient: () => ({}),
}))
vi.mock('#/integrations/trpc/react', () => {
  const procedure: unknown = new Proxy(() => ({}), { get: () => procedure })
  return { useTRPC: () => procedure }
})
vi.mock('./WorkspaceShell', () => ({
  NewMenu: () => null,
  WorkspaceShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}))

const page = (route: unknown) => {
  const Page = (route as { options: { component: ComponentType } }).options.component
  render(<Page />)
}

describe('a failed query shows an error with retry, not an empty page', () => {
  beforeEach(() => {
    state.error = new Error('boom')
    state.refetch.mockClear()
  })

  it.each([
    ['dashboard', Dashboard],
    ['reports', Reports],
    ['settings', Settings],
    ['billing', Billing],
    ['client books', Firm],
    ['client books detail', FirmClient],
  ])('%s', (_name, route) => {
    page(route)
    fireEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0]!)
    expect(state.refetch).toHaveBeenCalled()
  })

  it('still says so when access to a client was removed', () => {
    state.error = new Error('NO_ACCESS')
    page(FirmClient)
    expect(screen.getByRole('alert').textContent).toMatch(/do not have access/)
  })
})

describe('an empty dashboard', () => {
  it('offers the first invoice', () => {
    state.error = null
    page(Dashboard)
    expect(screen.getByText('Start with your first saved invoice')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Create an invoice' })).toBeTruthy()
  })
})
