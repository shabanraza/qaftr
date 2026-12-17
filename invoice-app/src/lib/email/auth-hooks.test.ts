import { beforeEach, describe, expect, it, vi } from 'vitest'

const sendEmail = vi.fn()
vi.mock('./send', () => ({ sendEmail: (...args: unknown[]) => sendEmail(...args) }))

import { sendResetPassword, sendWelcome } from './auth-hooks'
import { resetPasswordEmail, welcomeEmail } from './templates'

const user = { email: 'sara@example.com', name: 'Sara' }

describe('auth email hooks', () => {
  beforeEach(() => {
    sendEmail.mockReset()
    sendEmail.mockResolvedValue({ sent: true })
  })

  it('sends the welcome email with the verify link', async () => {
    await sendWelcome({ user, url: 'https://qaftr.com/api/auth/verify-email?token=t' })
    expect(sendEmail).toHaveBeenCalledWith(
      'sara@example.com',
      welcomeEmail({ name: 'Sara', verifyUrl: 'https://qaftr.com/api/auth/verify-email?token=t', siteUrl: 'https://qaftr.com' }),
    )
  })

  it('sends the reset email with the reset link', async () => {
    await sendResetPassword({ user, url: 'https://qaftr.com/reset-password?token=r' })
    expect(sendEmail).toHaveBeenCalledWith(
      'sara@example.com',
      resetPasswordEmail({ name: 'Sara', url: 'https://qaftr.com/reset-password?token=r' }),
    )
  })

  it('resolves even when sending rejects', async () => {
    sendEmail.mockRejectedValue(new Error('boom'))
    await expect(sendWelcome({ user, url: 'https://x' })).resolves.toBeUndefined()
    await expect(sendResetPassword({ user, url: 'https://x' })).resolves.toBeUndefined()
  })
})
