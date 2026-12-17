/**
 * better-auth email callbacks (src/lib/auth.ts). better-auth runs them through
 * advanced.backgroundTasks (Worker waitUntil), and they never throw, so signup
 * and reset requests never fail or slow down because of email.
 */
import { sendEmail } from './send'
import { resetPasswordEmail, welcomeEmail } from './templates'

interface AuthUser {
  email: string
  name: string
}

/** Public site origin for links in emails (no trailing slash). */
export function emailSiteUrl(): string {
  return (process.env.BETTER_AUTH_URL ?? 'https://qaftr.com').replace(/\/+$/, '')
}

async function safely(send: () => Promise<unknown>): Promise<void> {
  try {
    await send()
  } catch (e) {
    console.error('[email] auth email failed', (e as Error).message)
  }
}

export function sendWelcome({ user, url }: { user: AuthUser; url: string }): Promise<void> {
  return safely(() =>
    sendEmail(user.email, welcomeEmail({ name: user.name, verifyUrl: url, siteUrl: emailSiteUrl() })),
  )
}

export function sendResetPassword({ user, url }: { user: AuthUser; url: string }): Promise<void> {
  return safely(() => sendEmail(user.email, resetPasswordEmail({ name: user.name, url })))
}
