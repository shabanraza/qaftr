/** Database side of the reminder email (src/lib/email/nudge.ts). Server-only. */
import { sql } from 'drizzle-orm'
import { db } from '#/db'
import { emailPrefs } from '#/db/schema'
import type { NudgeCandidate } from './nudge'

export async function findNudgeCandidates(before: Date, limit: number): Promise<NudgeCandidate[]> {
  const res = await db.execute(sql`
    select u.id as "userId", u.email, u.name
    from "user" u
    join invoices i on i.owner_id = u.id
    left join email_prefs p on p.user_id = u.id
    where p.nudge_sent_at is null and p.unsubscribed_at is null
    group by u.id, u.email, u.name, u.created_at
    having count(i.id) = 1 and max(i.created_at) <= ${before.toISOString()}::timestamp
    order by u.created_at
    limit ${limit}
  `)
  return res.rows as unknown as NudgeCandidate[]
}

export async function markNudgeSent(userId: string, at: Date): Promise<void> {
  await db
    .insert(emailPrefs)
    .values({ userId, nudgeSentAt: at })
    .onConflictDoUpdate({ target: emailPrefs.userId, set: { nudgeSentAt: at } })
}

/** Returns false when the user no longer exists. */
export async function markUnsubscribed(userId: string, at: Date): Promise<boolean> {
  const exists = await db.execute(sql`select 1 from "user" where id = ${userId} limit 1`)
  if (exists.rows.length === 0) return false
  await db
    .insert(emailPrefs)
    .values({ userId, unsubscribedAt: at })
    .onConflictDoUpdate({ target: emailPrefs.userId, set: { unsubscribedAt: at } })
  return true
}
