import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const resetPassword = vi.fn()
vi.mock('#/lib/auth-client', () => ({
  authClient: { resetPassword: (...args: unknown[]) => resetPassword(...args) },
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

import { ResetPasswordCard } from './ResetPasswordCard'

function fill(value: string) {
  fireEvent.change(screen.getByLabelText('New password'), { target: { value } })
  fireEvent.submit(screen.getByLabelText('New password').closest('form')!)
}

describe('ResetPasswordCard', () => {
  beforeEach(() => resetPassword.mockReset())

  it('sets the new password and links to the workspace', async () => {
    resetPassword.mockResolvedValue({ data: { status: true }, error: null })
    render(<ResetPasswordCard lang="en" token="tok" />)
    fill('a-new-password')
    await waitFor(() => expect(screen.getByText('Your password is changed.')).toBeTruthy())
    expect(resetPassword).toHaveBeenCalledWith({ newPassword: 'a-new-password', token: 'tok' })
    expect(screen.getByRole('link', { name: 'Open my invoices' }).getAttribute('href')).toBe('/workspace')
  })

  it('shows the expired message without a token', () => {
    render(<ResetPasswordCard lang="en" token={undefined} />)
    expect(screen.getByText('This link has expired. Request a new one from the sign-in window.')).toBeTruthy()
    expect(screen.queryByLabelText('New password')).toBeNull()
  })

  it('shows the expired message when the token is rejected', async () => {
    resetPassword.mockResolvedValue({ data: null, error: { code: 'INVALID_TOKEN', message: 'invalid token' } })
    render(<ResetPasswordCard lang="en" token="old" />)
    fill('a-new-password')
    await waitFor(() =>
      expect(screen.getByText('This link has expired. Request a new one from the sign-in window.')).toBeTruthy(),
    )
  })

  it('does not submit a password shorter than 8 characters', () => {
    render(<ResetPasswordCard lang="en" token="tok" />)
    fill('short')
    expect(resetPassword).not.toHaveBeenCalled()
  })

  it('renders in Arabic', () => {
    render(<ResetPasswordCard lang="ar" token="tok" />)
    expect(screen.getByLabelText('كلمة المرور الجديدة')).toBeTruthy()
  })
})
