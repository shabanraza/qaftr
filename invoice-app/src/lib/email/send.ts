/**
 * Sends transactional email through the Cloudflare Email Sending binding
 * (`EMAIL` in wrangler.jsonc). Server-only. Never throws: a missing binding,
 * a domain that is not onboarded yet, or any send error returns { sent: false }
 * so auth, save and cron flows carry on.
 */
import { captureServerError } from '#/lib/observability/server'
import type { EmailContent } from './templates'
import { envEmailBinding  } from './binding'
import type {EmailBinding} from './binding';

export type { EmailBinding }

export const EMAIL_FROM = { email: 'noreply@qaftr.com', name: 'Qaftr' } as const
export const EMAIL_REPLY_TO = 'support@qaftr.com'

export async function sendEmail(
  to: string,
  content: EmailContent,
  opts: { headers?: Record<string, string>; binding?: EmailBinding | null } = {},
): Promise<{ sent: boolean }> {
  const binding = opts.binding !== undefined ? opts.binding : await envEmailBinding()
  if (!binding) {
    console.warn('[email] EMAIL binding missing; skipped:', content.subject)
    return { sent: false }
  }
  try {
    await binding.send({
      from: { ...EMAIL_FROM },
      replyTo: EMAIL_REPLY_TO,
      to,
      subject: content.subject,
      html: content.html,
      text: content.text,
      ...(opts.headers ? { headers: opts.headers } : {}),
    })
    return { sent: true }
  } catch (e) {
    const code = (e as { code?: string }).code ?? 'UNKNOWN'
    console.error('[email] send failed', code, (e as Error).message)
    captureServerError(e, 'email')
    return { sent: false }
  }
}
