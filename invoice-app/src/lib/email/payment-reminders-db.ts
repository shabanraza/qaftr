/** Database side of payment reminders (payment-reminders.ts). Server-only. */
import { and, eq, sql } from 'drizzle-orm'
import { db } from '#/db'
import { clients, invoiceEvents, paymentReminders } from '#/db/schema'
import { REMINDER_CATCH_UP_DAYS, REMINDER_DAYS } from './payment-reminders'
import type { ReminderCandidate, ReminderStage } from './payment-reminders'

/**
 * Unpaid invoices of Pro owners who turned reminders on and confirmed their own
 * address (customers reply to it). Left out: drafts, notes, invoices ZATCA has
 * not accepted yet, and invoices with a credit note, whose amount has changed.
 */
export async function findDueReminders(today: string, limit: number): Promise<ReminderCandidate[]> {
  const res = await db.execute(sql`
    with due as (
      select i.*, (i.due_date + interval '3 hours')::date as due_day,
        ${today}::date - (i.due_date + interval '3 hours')::date as days
      from invoices i
      where i.due_date is not null
        and i.status in ('unpaid', 'overdue')
        and coalesce(i.zatca_kind, 'invoice') = 'invoice'
        and i.zatca_status in ('not_required', 'reported', 'reported_with_warnings', 'cleared', 'cleared_with_warnings')
    ), staged as (
      select due.*, case
        when days between ${REMINDER_DAYS.due}::int and ${REMINDER_DAYS.due + REMINDER_CATCH_UP_DAYS}::int then 'due'
        when days between ${REMINDER_DAYS.late}::int and ${REMINDER_DAYS.late + REMINDER_CATCH_UP_DAYS}::int then 'late'
      end as stage
      from due
    )
    select s.id as "invoiceId", s.owner_id as "ownerId", c.id as "clientId", s.stage, s.seq_number as "seqNumber",
      s.total::text as total, s.currency, s.due_day::text as "dueDay", b.name_ar as "businessAr", b.name_en as "businessEn",
      b.bank_name as "bankName", b.iban, c.name as "clientName", trim(c.email) as "clientEmail", u.email as "ownerEmail"
    from staged s
    join businesses b on b.id = s.business_id and b.payment_reminders
    join clients c on c.id = s.client_id and c.reminders_stopped_at is null and trim(c.email) like '%_@_%'
    join "user" u on u.id = s.owner_id and u.email_verified
    join entitlements e on e.owner_id = s.owner_id and e.plan = 'pro' and e.status = 'active'
    where s.stage is not null
      and not exists (select 1 from payment_reminders r where r.invoice_id = s.id and r.stage = s.stage)
      and not exists (select 1 from invoices n where n.billing_reference_invoice_id = s.id and n.zatca_kind = 'credit-note')
    order by s.days desc, s.id
    limit ${limit}
  `)
  return res.rows as unknown as ReminderCandidate[]
}

export async function claimReminder(invoiceId: string, stage: ReminderStage): Promise<boolean> {
  const rows = await db.insert(paymentReminders).values({ invoiceId, stage }).onConflictDoNothing().returning({ id: paymentReminders.invoiceId })
  return rows.length > 0
}

export async function releaseReminder(invoiceId: string, stage: ReminderStage): Promise<void> {
  await db.delete(paymentReminders).where(and(eq(paymentReminders.invoiceId, invoiceId), eq(paymentReminders.stage, stage)))
}

export async function logReminder({ invoiceId, ownerId }: ReminderCandidate): Promise<void> {
  await db.insert(invoiceEvents).values({
    id: crypto.randomUUID(), invoiceId, ownerId, type: 'reminder_sent', channel: 'email', notes: 'Payment reminder emailed.',
  })
}

export async function stopClientReminders(clientId: string, at: Date): Promise<void> {
  await db.update(clients).set({ remindersStoppedAt: at }).where(eq(clients.id, clientId))
}
