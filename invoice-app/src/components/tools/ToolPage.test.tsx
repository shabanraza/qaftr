import { describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { renderWithRouter } from '#/test/render-with-router'

vi.mock('#/lib/auth-client', () => ({
  authClient: { useSession: () => ({ data: null }), signOut: vi.fn(), getSession: vi.fn() },
}))
vi.mock('#/components/instant-invoice/AuthGateDialog', () => ({ AuthGateDialog: () => null }))
vi.mock('#/lib/marketing/region-geo', () => ({
  getVisitorCountry: () => Promise.resolve({ country: null }),
}))

const { ToolPage } = await import('./ToolPage')

const page = (layout?: 'form') => (
  <ToolPage lang="en" breadcrumb={null} title="A tool" subtitle="One line." layout={layout}>
    <div />
  </ToolPage>
)

describe('tool page frame', () => {
  it('centres the title of a calculator and leaves a document form left aligned', async () => {
    renderWithRouter(page())
    const calculator = (await screen.findByRole('heading', { level: 1 })).closest('.qaftr-tool')!
    expect(calculator.getAttribute('data-layout')).toBe('focus')
    cleanup()

    renderWithRouter(page('form'))
    const form = (await screen.findByRole('heading', { level: 1 })).closest('.qaftr-tool')!
    expect(form.getAttribute('data-layout')).toBe('form')
  })
})
