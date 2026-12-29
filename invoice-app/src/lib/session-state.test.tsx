import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'

type State = { data: { user: { id: string } } | null; isPending: boolean; error?: unknown }
const h = vi.hoisted(() => ({
  state: { data: null, isPending: false } as State,
  refetch: vi.fn(),
}))
vi.mock('#/lib/auth-client', () => ({
  authClient: {
    useSession: () => h.state,
    $store: { atoms: { session: { get: () => ({ ...h.state, refetch: h.refetch }) } } },
  },
}))

const { KNOWN_USER_SCRIPT, refreshSession, useSignedIn } = await import('./session-state')
const USER = { user: { id: 'u1' } }

function Probe() {
  return <p>{useSignedIn() ? 'in' : 'out'}</p>
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.className = ''
  h.state = { data: null, isPending: false }
  h.refetch.mockReset()
})

describe('useSignedIn', () => {
  it('shows a new visitor the signed-out buttons at once while the session loads', () => {
    h.state = { data: null, isPending: true }
    render(<Probe />)
    expect(screen.getByText('out')).toBeTruthy()
  })

  it('keeps a returning signed-in user signed in while the session loads', async () => {
    h.state = { data: USER, isPending: false }
    render(<Probe />).unmount()
    h.state = { data: null, isPending: true }
    render(<Probe />)
    await waitFor(() => expect(screen.getByText('in')).toBeTruthy())
  })

  it('switches to signed out once the server says so, and remembers it', () => {
    h.state = { data: USER, isPending: false }
    render(<Probe />).unmount()
    h.state = { data: null, isPending: false }
    const view = render(<Probe />)
    expect(screen.getByText('out')).toBeTruthy()
    view.unmount()
    h.state = { data: null, isPending: true }
    render(<Probe />)
    expect(screen.getByText('out')).toBeTruthy()
  })
})

describe('KNOWN_USER_SCRIPT (runs before first paint)', () => {
  const run = () => new Function(KNOWN_USER_SCRIPT)()
  const marked = () => document.documentElement.classList.contains('qaftr-known-user')

  it('marks the page only on a device that was signed in', () => {
    run()
    expect(marked()).toBe(false)
    localStorage.setItem('qaftr:signed-in', '1')
    run()
    expect(marked()).toBe(true)
  })

  it('never leaves the buttons hidden when the session check fails, and keeps the hint', () => {
    localStorage.setItem('qaftr:signed-in', '1')
    run()
    h.state = { data: null, isPending: false, error: { status: 500 } }
    render(<Probe />)
    expect(screen.getByText('out')).toBeTruthy()
    expect(marked()).toBe(false)
    expect(localStorage.getItem('qaftr:signed-in')).toBe('1')
  })

  it('lets the signed-out buttons back once the session has ended', () => {
    localStorage.setItem('qaftr:signed-in', '1')
    run()
    h.state = { data: null, isPending: false }
    render(<Probe />)
    expect(marked()).toBe(false)
  })
})

describe('refreshSession', () => {
  it('returns once the page knows the user', async () => {
    h.refetch.mockImplementation(async () => { h.state = { data: USER, isPending: false } })
    expect(await refreshSession(0)).toBe(true)
    expect(h.refetch).toHaveBeenCalledTimes(1)
  })

  it('tries again when one session check fails', async () => {
    h.refetch
      .mockImplementationOnce(async () => {})
      .mockImplementationOnce(async () => { h.state = { data: USER, isPending: false } })
    expect(await refreshSession(0)).toBe(true)
    expect(h.refetch).toHaveBeenCalledTimes(2)
  })

  it('gives up after three tries instead of hanging', async () => {
    h.refetch.mockResolvedValue(undefined)
    expect(await refreshSession(0)).toBe(false)
    expect(h.refetch).toHaveBeenCalledTimes(3)
  })
})
