import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const requestPasswordReset = vi.fn()
const signUpEmail = vi.fn()
vi.mock('#/lib/auth-client', () => ({
  authClient: {
    requestPasswordReset: (...args: unknown[]) => requestPasswordReset(...args),
    signUp: { email: (...args: unknown[]) => signUpEmail(...args) },
    signIn: { email: vi.fn() },
  },
}))
vi.mock('#/lib/analytics/track', () => ({ track: vi.fn() }))

import { AuthGateDialog } from './AuthGateDialog'

const SENT_EN = "If this email has an account, we've sent it a link to set a new password."

function renderDialog(initialMode: 'signup' | 'signin', lang: 'ar' | 'en' = 'en') {
  return render(
    <AuthGateDialog lang={lang} open initialMode={initialMode} onClose={() => {}} onSuccess={() => {}} />,
  )
}

describe('AuthGateDialog forgot password', () => {
  beforeEach(() => {
    requestPasswordReset.mockReset()
    signUpEmail.mockReset()
  })

  it('offers "Forgot password?" in sign-in mode only', () => {
    const { unmount } = renderDialog('signup')
    expect(screen.queryByRole('button', { name: 'Forgot password?' })).toBeNull()
    unmount()
    renderDialog('signin')
    expect(screen.getByRole('button', { name: 'Forgot password?' })).toBeTruthy()
  })

  it('sends a reset link that returns to /reset-password', async () => {
    requestPasswordReset.mockResolvedValue({ data: { status: true }, error: null })
    renderDialog('signin')
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
    expect(screen.queryByLabelText('Password')).toBeNull()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sara@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    await waitFor(() => expect(screen.getByText(SENT_EN)).toBeTruthy())
    expect(requestPasswordReset).toHaveBeenCalledWith({
      email: 'sara@example.com',
      redirectTo: '/reset-password?lang=en',
    })
  })

  it('shows the same message when the request fails', async () => {
    requestPasswordReset.mockResolvedValue({ data: null, error: { message: 'User not found' } })
    renderDialog('signin')
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'nobody@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    await waitFor(() => expect(screen.getByText(SENT_EN)).toBeTruthy())
    expect(screen.queryByText('User not found')).toBeNull()
  })

  it('uses /reset-password without a lang param in Arabic', async () => {
    requestPasswordReset.mockResolvedValue({ data: { status: true }, error: null })
    renderDialog('signin', 'ar')
    fireEvent.click(screen.getByRole('button', { name: 'نسيت كلمة المرور؟' }))
    fireEvent.change(screen.getByLabelText('البريد الإلكتروني'), { target: { value: 'sara@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'إرسال رابط التعيين' }))
    await waitFor(() => expect(requestPasswordReset).toHaveBeenCalled())
    expect(requestPasswordReset.mock.calls[0][0].redirectTo).toBe('/reset-password')
  })

  it('asks the verify link to land on the workspace after signup', async () => {
    signUpEmail.mockResolvedValue({ data: {}, error: null })
    renderDialog('signup')
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sara@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'longenough' } })
    fireEvent.submit(screen.getByLabelText('Password').closest('form')!)
    await waitFor(() => expect(signUpEmail).toHaveBeenCalled())
    expect(signUpEmail.mock.calls[0][0].callbackURL).toBe('/workspace?lang=en')
  })
})
