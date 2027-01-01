/**
 * Pro: emails a customer when an invoice is due, and once more a week later.
 * Runs once a day, an hour after the one-week reminder (src/server.ts).
 * Each reminder is claimed in the database before it is sent, so a customer
 * never gets the same one twice, even if two runs overlap.
 */
import { todayInSaudi } from '#/lib/sa/format'
import type { sendEmail } from './send'
import { paymentReminderEmail, senderName } from './templates'
import { stopRemindersUrl } from './unsubscribe'

export type ReminderStage = 'due' | 'late'
/** Days after the due date. */
export const REMINDER_DAYS: Record<ReminderStage, number> = { due: 0, late: 7 }
/** A missed or full run is made up for on the next days; anything older is left alone. */
export const REMINDER_CATCH_UP_DAYS = 2
/**
 * Resend's free plan sends 100 emails a day, password resets included, and a
 * Worker on Cloudflare's free plan may make 50 requests per run.
 */
export const REMINDER_BATCH_LIMIT = 40
/** The hour of the cron run that sends them: 10:00 in Riyadh. */
export const shouldRunPaymentReminders = (now: Date) => now.getUTCHours() === 7

export interface ReminderCandidate {
  invoiceId: string
  ownerId: string
  clientId: string
  stage: ReminderStage
  seqNumber: number
  total: string
  currency: string
  /** YYYY-MM-DD in Saudi Arabia. */
  dueDay: string
  businessAr: string
  businessEn: string | null
  bankName: string | null
  iban: string | null
  clientName: string
  clientEmail: string
  ownerEmail: string
}

export type ReminderKey = Pick<ReminderCandidate, 'invoiceId' | 'stage'>

export interface PaymentReminderDeps {
  findDue: (today: string, limit: number) => Promise<ReminderCandidate[]>
  /** Returns the ones this run may send; the others were already taken. */
  claim: (reminders: ReminderKey[]) => Promise<ReminderKey[]>
  release: (reminders: ReminderKey[]) => Promise<void>
  /** Adds them to each invoice's history. */
  log: (reminders: ReminderCandidate[]) => Promise<void>
  send: typeof sendEmail
  siteUrl: string
  secret: string
  now: Date
}

const key = (r: ReminderKey) => `${r.stage}:${r.invoiceId}`
/** Resend takes a few emails a second. */
const GAP_MS = 250

/** One database call for all claims, one for the history and one for releases: a Worker may make few requests per run. */
export async function runPaymentReminders(deps: PaymentReminderDeps): Promise<{ sent: number; failed: number }> {
  const due = await deps.findDue(todayInSaudi(deps.now), REMINDER_BATCH_LIMIT)
  if (!due.length) return { sent: 0, failed: 0 }
  if (due.length === REMINDER_BATCH_LIMIT) console.warn('[email] payment reminders: daily limit reached, the rest wait')
  const claimed = new Set((await deps.claim(due)).map(key))
  const sent: ReminderCandidate[] = []
  const refused: ReminderCandidate[] = []
  let failed = 0
  for (const r of due.filter((d) => claimed.has(key(d)))) {
    if (sent.length + failed > 0) await new Promise((done) => setTimeout(done, GAP_MS))
    try {
      const stopUrl = await stopRemindersUrl(deps.siteUrl, r.clientId, deps.secret)
      const result = await deps.send(r.clientEmail, paymentReminderEmail({ ...r, stopUrl }), {
        fromName: senderName(r.businessAr),
        replyTo: r.ownerEmail,
        headers: { 'List-Unsubscribe': `<${stopUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      })
      if (result.sent) {
        sent.push(r)
        continue
      }
      failed++
      // No answer may mean it went out: better one reminder too few than the same one twice.
      if (!result.unsure) refused.push(r)
    } catch (e) {
      console.error('[email] payment reminder failed for one invoice', (e as Error).message)
      failed++
    }
  }
  const after = async (rows: ReminderCandidate[], save: (rows: ReminderCandidate[]) => Promise<void>) => {
    if (rows.length) await save(rows).catch((e: unknown) => console.error('[email] payment reminders not recorded', (e as Error).message))
  }
  await after(refused, deps.release)
  await after(sent, deps.log)
  return { sent: sent.length, failed }
}
