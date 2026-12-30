import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithRouter } from '#/test/render-with-router'

type Session = { data: null | { user: { id: string } }; isPending: boolean }
const session = vi.hoisted(() => ({
  value: { data: null, isPending: false } as { data: null | { user: { id: string } }; isPending: boolean },
  listeners: new Set<() => void>(),
}))
vi.mock('#/lib/auth-client', async () => {
  const { useSyncExternalStore } = await import('react')
  const subscribe = (listener: () => void) => {
    session.listeners.add(listener)
    return () => session.listeners.delete(listener)
  }
  return { authClient: { useSession: () => useSyncExternalStore(subscribe, () => session.value) } }
})

const setSession = (value: Session) =>
  act(() => {
    session.value = value
    session.listeners.forEach((listener) => listener())
  })

const { SignInPrompt } = await import('./SignInPrompt')

describe('SignInPrompt', () => {
  beforeEach(() => {
    session.value = { data: null, isPending: false }
  })

  it('shows the sign-in form; closing it stays on the home page without the reminder', async () => {
    const { router } = renderWithRouter(
      <SignInPrompt lang="en" target="/workspace/invoices" />,
      '/?lang=en&signin=%2Fworkspace%2Finvoices',
    )
    expect(await screen.findByRole('dialog', { name: 'Sign in to Qaftr' })).toBeTruthy()
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(router.state.location.search).toEqual({ lang: 'en' }))
    expect(router.state.location.pathname).toBe('/')
  })

  it('opens the page they asked for once they are signed in', async () => {
    session.value = { data: { user: { id: 'u1' } }, isPending: false }
    const { router } = renderWithRouter(<SignInPrompt lang="en" target="/workspace/invoices" />, '/?lang=en')
    await waitFor(() => expect(router.state.location.pathname).toBe('/workspace/invoices'))
    expect(router.state.location.search).toEqual({ lang: 'en' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps what was typed when the session is checked again on returning to the tab', async () => {
    renderWithRouter(<SignInPrompt lang="en" target="/workspace" />, '/?lang=en')
    const email = await screen.findByLabelText<HTMLInputElement>(/email/i)
    fireEvent.change(email, { target: { value: 'a@example.com' } })
    setSession({ data: null, isPending: true })
    setSession({ data: null, isPending: false })
    expect(screen.getByLabelText<HTMLInputElement>(/email/i).value).toBe('a@example.com')
  })

  it('does not flash the form while the session is still loading', async () => {
    session.value = { data: null, isPending: true }
    renderWithRouter(<SignInPrompt lang="ar" target="/workspace" />, '/')
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
