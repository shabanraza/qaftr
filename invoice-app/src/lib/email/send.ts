/**
 * Sends transactional email through Resend's REST API. Server-only. Never
 * throws: a missing RESEND_API_KEY, a refused email (quota, domain not
 * verified) or a network error returns { sent: false }, so auth, save and cron
 * flows carry on. Setup: docs/EMAIL.md.
 */
import { captureServerError } from '#/lib/observability/server'
import type { EmailContent } from './templates'

export const EMAIL_FROM = 'Qaftr <noreply@qaftr.com>'
export const EMAIL_REPLY_TO = 'support@qaftr.com'

const RESEND_URL = 'https://api.resend.com/emails'
const TIMEOUT_MS = 10_000

async function refusal(response: Response): Promise<Error> {
  const body = (await response.json().catch(() => null)) as { name?: string; message?: string } | null
  return new Error(`Resend ${response.status} ${body?.name ?? 'unknown'}: ${body?.message ?? 'no details'}`)
}

export async function sendEmail(
  to: string,
  content: EmailContent,
  opts: { headers?: Record<string, string>; replyTo?: string; fromName?: string; apiKey?: string; fetchFn?: typeof fetch } = {},
): Promise<{ sent: boolean; /** No answer came: it may still have gone out. */ unsure?: true }> {
  const apiKey = opts.apiKey ?? process.env.RESEND_API_KEY
  if (!apiKey) {
    console.warn('[email] RESEND_API_KEY missing; skipped:', content.subject)
    return { sent: false }
  }
  const fetchFn = opts.fetchFn ?? fetch
  let answered = false
  try {
    const response = await fetchFn(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: opts.fromName ? `"${opts.fromName}" <noreply@qaftr.com>` : EMAIL_FROM,
        reply_to: opts.replyTo ?? EMAIL_REPLY_TO,
        to,
        subject: content.subject,
        html: content.html,
        text: content.text,
        ...(opts.headers ? { headers: opts.headers } : {}),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    answered = true
    if (!response.ok) throw await refusal(response)
    return { sent: true }
  } catch (e) {
    console.error('[email] send failed', (e as Error).message)
    captureServerError(e, 'email')
    return answered ? { sent: false } : { sent: false, unsure: true }
  }
}
