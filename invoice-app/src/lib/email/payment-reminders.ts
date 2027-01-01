/**
 * Pro: emails a customer when an invoice is due, and once more a week later.
 * Runs in the same daily cron run as the one-week reminder (src/server.ts).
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
/** Resend's free plan sends 100 emails a day, password resets included. */
export const REMINDER_BATCH_LIMIT = 40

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

export interface PaymentReminderDeps {
  findDue: (today: string, limit: number) => Promise<ReminderCandidate[]>
  /** False when this reminder was already taken. */
  claim: (invoiceId: string, stage: ReminderStage) => Promise<boolean>
  release: (invoiceId: string, stage: ReminderStage) => Promise<void>
  /** Adds it to the invoice's history. */
  log: (reminder: ReminderCandidate) => Promise<void>
  send: typeof sendEmail
  siteUrl: string
  secret: string
  now: Date
}

export async function runPaymentReminders(deps: PaymentReminderDeps): Promise<{ sent: number; failed: number }> {
  const due = await deps.findDue(todayInSaudi(deps.now), REMINDER_BATCH_LIMIT)
  if (due.length === REMINDER_BATCH_LIMIT) console.warn('[email] payment reminders: daily limit reached, the rest wait')
  let sent = 0
  let failed = 0
  for (const r of due) {
    try {
      const stopUrl = await stopRemindersUrl(deps.siteUrl, r.clientId, deps.secret)
      if (!(await deps.claim(r.invoiceId, r.stage))) continue
      const result = await deps.send(r.clientEmail, paymentReminderEmail({ ...r, stopUrl }), {
        fromName: senderName(r.businessAr),
        replyTo: r.ownerEmail,
        headers: { 'List-Unsubscribe': `<${stopUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      })
      if (!result.sent) {
        failed++
        await deps.release(r.invoiceId, r.stage)
        continue
      }
      sent++
      await deps.log(r).catch((e: unknown) => console.error('[email] reminder not logged', (e as Error).message))
    } catch (e) {
      console.error('[email] payment reminder failed for one invoice', (e as Error).message)
      failed++
    }
  }
  return { sent, failed }
}
