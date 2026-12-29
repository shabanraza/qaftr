import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

const send = vi.fn()
vi.mock('#/lib/auth-client', () => ({
  authClient: { useSession: () => ({ data: { user: { email: 'a@example.com' } } }), sendVerificationEmail: send },
}))
const { ExpiredLinkNotice } = await import('./ExpiredLinkNotice')

describe('ExpiredLinkNotice', () => {
  beforeEach(() => send.mockReset())

  it('says the link no longer works and sends a new one', async () => {
    send.mockResolvedValue({ error: null })
    render(<ExpiredLinkNotice lang="en" />)
    expect(screen.getByText('That confirmation link no longer works.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Send a new link' }))
    expect(await screen.findByText('Sent. Check your inbox.')).toBeTruthy()
    expect(send).toHaveBeenCalledWith({ email: 'a@example.com', callbackURL: '/workspace?lang=en' })
  })

  it('says so when sending fails', async () => {
    send.mockResolvedValue({ error: { status: 500 } })
    render(<ExpiredLinkNotice lang="en" />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a new link' }))
    expect((await screen.findByRole('alert')).textContent).toBe("Couldn't send it. Try again.")
  })
})
