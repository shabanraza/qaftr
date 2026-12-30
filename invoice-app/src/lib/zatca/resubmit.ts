/**
 * Resend an already-signed invoice from its stored XML (Retry button and the
 * cron sweeper). Server-only.
 */
import { and, asc, eq, gt, inArray, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm'
import { createZatcaClient } from '@zatca/shared/zatca-phase2'
import { db } from '#/db'
import { businesses, egsUnits, invoices, zatcaSubmissions } from '#/db/schema'
import { loadSigningCredential } from './egs-store'
import type { SigningCredential, ZatcaIssueStatus } from './issue'
import { clearedKey, submitClaimed } from './issue'
import { issueStored } from './issue-stored'
import type { OnboardingEnv } from './onboarding'
import { reportKind, reportOnce, saveAndReport } from './report'
import { reportZatcaFailure } from '#/lib/observability/server'
import type { DocumentKind } from './document-kind'
import type { SweepCandidate, SweepSummary } from './sweeper'
import { sweepPending } from './sweeper'
import { endOfRiyadhDay } from './riyadh-time'
import type { XmlStore } from './xml-store'

export interface SignedInvoiceRef {
  invoiceId: string
  egsUnitId: string
  activeCredentialId: string
  signedXmlKey: string
  invoiceHash: string
  zatcaUuid: string
  zatcaSubtype: 'standard' | 'simplified'
  zatcaKind: DocumentKind | null
}

export async function resubmitInvoice(p: {
  ref: SignedInvoiceRef
  env: OnboardingEnv
  store: XmlStore
  attempt: number
  credential?: SigningCredential
}): Promise<ZatcaIssueStatus> {
  const { ref } = p
  const credential = p.credential ?? (await loadSigningCredential(ref.egsUnitId, ref.activeCredentialId))
  const signedXml = await p.store.get(ref.signedXmlKey)
  if (!signedXml) throw new Error(`Signed XML missing for invoice ${ref.invoiceId}`)
  return submitClaimed({
    deps: {
      client: createZatcaClient({ environment: p.env }),
      putXml: (k, x) => p.store.put(k, x),
      saveOutcome: (o) =>
        saveAndReport({ invoiceId: ref.invoiceId, egsUnitId: ref.egsUnitId, uuid: ref.zatcaUuid, env: p.env, kind: reportKind(ref.zatcaKind, ref.zatcaSubtype) }, o),
    },
    credential,
    claim: { invoiceHash: ref.invoiceHash, uuid: ref.zatcaUuid, subtype: ref.zatcaSubtype, signedXmlKey: ref.signedXmlKey },
    signedXml,
    attempt: p.attempt,
  })
}

type PendingRow = SweepCandidate & SignedInvoiceRef

/** Resends of one device in one run. */
const PENDING_PER_UNIT = 50

async function loadPending(env: OnboardingEnv, now: Date): Promise<PendingRow[]> {
  // Nearest deadline first, then no deadline, then overdue: the order sweepPending uses.
  const urgency = [
    sql`case when ${invoices.reportDueAt} is null then 1 when ${lte(invoices.reportDueAt, now)} then 2 else 0 end`,
    sql`${invoices.reportDueAt}`,
  ]
  const ranked = db
    .select({ id: invoices.id, place: sql<number>`row_number() over (partition by ${invoices.egsUnitId} order by ${sql.join(urgency, sql`, `)})`.as('place') })
    .from(invoices)
    .innerJoin(egsUnits, eq(invoices.egsUnitId, egsUnits.id))
    .where(
      and(
        inArray(invoices.zatcaStatus, ['signed', 'pending_clearance']),
        eq(egsUnits.env, env),
        // ZATCA refuses every call made with an expired certificate.
        or(isNull(egsUnits.certNotAfter), gt(egsUnits.certNotAfter, now)),
      ),
    )
    .as('ranked')
  const rows = await db
    .select({
      invoiceId: invoices.id,
      egsUnitId: egsUnits.id,
      activeCredentialId: egsUnits.activeCredentialId,
      status: invoices.zatcaStatus,
      reportDueAt: invoices.reportDueAt,
      signedXmlKey: invoices.signedXmlKey,
      invoiceHash: invoices.invoiceHash,
      zatcaUuid: invoices.zatcaUuid,
      zatcaSubtype: invoices.zatcaSubtype,
      zatcaKind: invoices.zatcaKind,
      attempts: sql<number>`(select count(*)::int from ${zatcaSubmissions} s where s.invoice_id = ${invoices.id} and s.requested_at >= ${invoices.signedAt})`,
      lastAttemptAt: sql<string | null>`(select max(s.requested_at) from ${zatcaSubmissions} s where s.invoice_id = ${invoices.id} and s.requested_at >= ${invoices.signedAt})`,
    })
    .from(ranked)
    .innerJoin(invoices, eq(invoices.id, ranked.id))
    .innerJoin(egsUnits, eq(invoices.egsUnitId, egsUnits.id))
    // After a 401, one resend per run is enough to find out that the certificate works again.
    .where(sql`${ranked.place} <= case when ${egsUnits.credentialRejectedAt} is null then ${PENDING_PER_UNIT}::int else 1 end`)
    .orderBy(...urgency)
    .limit(500)
  return rows.flatMap((r) =>
    r.activeCredentialId && r.signedXmlKey && r.invoiceHash && r.zatcaUuid && r.zatcaSubtype
      ? [
          {
            invoiceId: r.invoiceId,
            egsUnitId: r.egsUnitId,
            activeCredentialId: r.activeCredentialId,
            status: r.status as SweepCandidate['status'],
            reportDueAt: r.reportDueAt,
            signedXmlKey: r.signedXmlKey,
            invoiceHash: r.invoiceHash,
            zatcaUuid: r.zatcaUuid,
            zatcaSubtype: r.zatcaSubtype,
            zatcaKind: r.zatcaKind,
            attempts: Number(r.attempts),
            // timestamp without time zone, stored as UTC
            lastAttemptAt: r.lastAttemptAt ? new Date(`${r.lastAttemptAt.replace(' ', 'T')}Z`) : null,
          },
        ]
      : [],
  )
}

/** Give the page that saved the invoice time to send it itself. */
const QUEUE_GRACE_MS = 5 * 60_000
const QUEUE_LIMIT = 100
/** Of those, for one business: a long queue of one shop leaves room for the others. */
const QUEUE_PER_BUSINESS = 20

/**
 * Sign and send invoices that were saved but never sent. Devices that cannot
 * sign now (see unitProblem) are left out, so their queue holds nobody up; the
 * longest-waiting go first, and a failed attempt goes to the back.
 */
async function sendQueued(env: OnboardingEnv, now: Date, until: number): Promise<{ sent: number; left: number }> {
  const ranked = db
    .select({ id: invoices.id, place: sql<number>`row_number() over (partition by ${invoices.businessId} order by ${invoices.updatedAt}, ${invoices.id})`.as('place') })
    .from(invoices)
    .innerJoin(egsUnits, and(eq(egsUnits.businessId, invoices.businessId), eq(egsUnits.env, env), eq(egsUnits.status, 'active')))
    .innerJoin(businesses, eq(businesses.id, invoices.businessId))
    .where(
      and(
        eq(invoices.zatcaStatus, 'queued'),
        ne(invoices.status, 'draft'),
        lte(invoices.updatedAt, new Date(now.getTime() - QUEUE_GRACE_MS)),
        lte(invoices.issueDate, endOfRiyadhDay(now)),
        isNull(egsUnits.credentialRejectedAt),
        or(isNull(egsUnits.certNotAfter), gt(egsUnits.certNotAfter, now)),
        env === 'sandbox' ? undefined : or(isNull(egsUnits.vatNumber), isNull(businesses.vatNumber), eq(egsUnits.vatNumber, businesses.vatNumber)),
      ),
    )
    .as('ranked')
  const rows = await db
    .select({ invoice: invoices })
    .from(ranked)
    .innerJoin(invoices, eq(invoices.id, ranked.id))
    .where(lte(ranked.place, QUEUE_PER_BUSINESS))
    .orderBy(asc(ranked.place), asc(invoices.updatedAt))
    .limit(QUEUE_LIMIT)
  let sent = 0
  for (const { invoice } of rows) {
    if (Date.now() >= until) break
    try {
      await issueStored(invoice.ownerId, invoice, env)
      sent += 1
    } catch (e) {
      console.warn('[zatca] queued invoice not sent', { invoiceId: invoice.id, error: (e as Error).message })
      await db.update(invoices).set({ updatedAt: new Date() }).where(and(eq(invoices.id, invoice.id), eq(invoices.zatcaStatus, 'queued')))
    }
  }
  return { sent, left: rows.length - sent }
}

/** Moves stamped copies that could not be stored at the time (see issue.ts) into the XML store. */
async function storePendingXml(env: OnboardingEnv, store: XmlStore): Promise<void> {
  const rows = await db
    .select({ id: invoices.id, uuid: invoices.zatcaUuid, signedXmlKey: invoices.signedXmlKey, xml: invoices.clearedXmlPending })
    .from(invoices)
    .innerJoin(egsUnits, and(eq(egsUnits.id, invoices.egsUnitId), eq(egsUnits.env, env)))
    .where(isNotNull(invoices.clearedXmlPending))
    .limit(20)
  for (const r of rows) {
    if (!r.xml || !r.signedXmlKey || !r.uuid) continue
    try {
      const key = clearedKey(r.signedXmlKey)
      await store.put(key, r.xml)
      await db.update(invoices).set({ clearedXmlKey: key, clearedXmlPending: null }).where(and(eq(invoices.id, r.id), eq(invoices.zatcaUuid, r.uuid)))
    } catch (e) {
      console.error('[zatca] cleared XML still not stored', { invoiceId: r.id, error: (e as Error).message })
    }
  }
}

/**
 * Invoices that passed the 24-hour deadline in the last full hour, so each is
 * seen by one run. Also those of a device whose certificate has expired, which
 * the job no longer sends.
 */
async function reportPastDeadline(env: OnboardingEnv, now: Date): Promise<void> {
  const HOUR = 3_600_000
  const to = new Date(Math.floor(now.getTime() / HOUR) * HOUR)
  const late = await db
    .select({ id: invoices.id })
    .from(invoices)
    .innerJoin(egsUnits, and(eq(egsUnits.id, invoices.egsUnitId), eq(egsUnits.env, env)))
    .where(and(eq(invoices.zatcaStatus, 'signed'), gt(invoices.reportDueAt, new Date(to.getTime() - HOUR)), lte(invoices.reportDueAt, to)))
  if (late.length) reportZatcaFailure({ step: 'deadline', code: 'PAST_24_HOURS', env })
}

/** A cron run may last 15 minutes; a call to ZATCA may take one. */
const RUN_BUDGET_MS = 10 * 60_000

/** One cron run: resend what is signed (it has a deadline), then send what was only saved. */
export async function runZatcaSweep(p: { env: OnboardingEnv; store: XmlStore; now?: Date; budgetMs?: number }): Promise<SweepSummary> {
  const now = p.now ?? new Date()
  const budget = p.budgetMs ?? RUN_BUDGET_MS
  const start = Date.now()
  await storePendingXml(p.env, p.store)
  await reportPastDeadline(p.env, now)
  const candidates = await loadPending(p.env, now)
  const credentials = new Map<string, Promise<SigningCredential>>()
  const summary = await sweepPending({
    candidates,
    now,
    // The rest of the time is for the queue, also while ZATCA answers slowly.
    until: start + budget * 0.6,
    submit: async (c, attempt) => {
      const ref = c as PendingRow
      if (!credentials.has(ref.egsUnitId)) credentials.set(ref.egsUnitId, loadSigningCredential(ref.egsUnitId, ref.activeCredentialId))
      try {
        return await resubmitInvoice({ ref, env: p.env, store: p.store, attempt, credential: await credentials.get(ref.egsUnitId)! })
      } catch (error) {
        // Nothing reached ZATCA (stored XML or key not readable), so no attempt is on record.
        await reportOnce(ref.invoiceId, { step: 'send', code: 'UNEXPECTED', env: p.env, kind: reportKind(ref.zatcaKind, ref.zatcaSubtype), error })
        throw error
      }
    },
  })
  const queued = await sendQueued(p.env, now, start + budget)
  if (queued.sent || queued.left) console.log('[zatca] queue', JSON.stringify(queued))
  if (summary.attempted || summary.overdue) console.log('[zatca] sweep', JSON.stringify(summary))
  if (summary.overdue) console.error('[zatca] invoices past the 24-hour reporting deadline', summary.overdue)
  return summary
}
