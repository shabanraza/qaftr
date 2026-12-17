/**
 * One reminder email for users whose only invoice is a week old. Runs from the
 * hourly cron (src/server.ts), but only in the 06:00 UTC run (09:00 Riyadh), so
 * it never wakes the database more often than the ZATCA sweep already does.
 * A user is marked only after a successful send, so a skipped send (no EMAIL
 * binding yet) leaves them for the next day.
 */
import type { sendEmail } from './send'
import { nudgeEmail } from './templates'
import { unsubscribeUrl } from './unsubscribe'

export const NUDGE_HOUR_UTC = 6
export const NUDGE_AFTER_DAYS = 7
export const NUDGE_BATCH_LIMIT = 50

export interface NudgeCandidate {
  userId: string
  email: string
  name: string
}

export interface NudgeDeps {
  /** Users with exactly one invoice created at or before `before`, never nudged, not unsubscribed. */
  findCandidates: (before: Date, limit: number) => Promise<NudgeCandidate[]>
  markSent: (userId: string, at: Date) => Promise<void>
  send: typeof sendEmail
  siteUrl: string
  secret: string
  now: Date
}

export function shouldRunNudge(now: Date): boolean {
  return now.getUTCHours() === NUDGE_HOUR_UTC
}

export async function runNudge(deps: NudgeDeps): Promise<{ sent: number; failed: number }> {
  const before = new Date(deps.now.getTime() - NUDGE_AFTER_DAYS * 24 * 60 * 60 * 1000)
  const candidates = await deps.findCandidates(before, NUDGE_BATCH_LIMIT)
  let sent = 0
  let failed = 0
  for (const user of candidates) {
    try {
      const link = await unsubscribeUrl(deps.siteUrl, user.userId, deps.secret)
      const result = await deps.send(
        user.email,
        nudgeEmail({ name: user.name, siteUrl: deps.siteUrl, unsubscribeUrl: link }),
        {
          headers: {
            'List-Unsubscribe': `<${link}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        },
      )
      if (!result.sent) {
        failed++
        continue
      }
      await deps.markSent(user.userId, deps.now)
      sent++
    } catch (e) {
      // One user's failure never stops the run. If the send went out but
      // marking failed, that user can get the reminder again the next day.
      console.error('[email] nudge failed for one user', (e as Error).message)
      failed++
    }
  }
  return { sent, failed }
}
