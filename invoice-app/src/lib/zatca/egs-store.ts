/**
 * Database side of invoice signing: the ICV/PIH compare-and-swap, credential
 * loading, and recording ZATCA outcomes. Server-only.
 */
import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { privateKeyFromPem } from '@zatca/shared/zatca-phase2'
import { db } from '#/db'
import { egsUnits, invoices, zatcaCredentials, zatcaSubmissions } from '#/db/schema'
import { keyRingFromProcessEnv, openCredentialSecrets } from './credential-crypto'
import type { ChainClaim, IssueOutcome, SigningCredential } from './issue'
import { startOfCurrentMonth } from '#/lib/billing/free-plan'
import type { OnboardingEnv } from './onboarding'

export async function readChain(egsUnitId: string) {
  const [row] = await db
    .select({ lastIcv: egsUnits.lastIcv, lastPih: egsUnits.lastPih })
    .from(egsUnits)
    .where(eq(egsUnits.id, egsUnitId))
    .limit(1)
  if (!row) throw new Error('EGS unit not found')
  return row
}

/**
 * Invoices of this account that hold a place in this month's free allowance (see
 * allowance.ts). A place belongs to the month the invoice was first signed in, and
 * the invoice keeps it, also while it is refused: a retry keeps signed_at, and a
 * refused document sent again leaves its own behind in zatca_replaced_documents.
 */
const heldPlaces = (ownerId: string, env: OnboardingEnv, exceptInvoiceId: string | null) => sql`
  SELECT count(*)::int FROM invoices i JOIN egs_units u ON u.id = i.egs_unit_id
   WHERE i.owner_id = ${ownerId} AND u.env = ${env}
     AND coalesce(i.zatca_kind, 'invoice') = 'invoice'
     AND i.zatca_status NOT IN ('not_required', 'draft', 'queued')
     AND coalesce(
           (SELECT min(r.signed_at) FROM zatca_replaced_documents r JOIN egs_units ru ON ru.id = r.egs_unit_id
             WHERE r.invoice_id = i.id AND ru.env = ${env}),
           i.signed_at) >= ${startOfCurrentMonth().toISOString()}::timestamp
     AND i.id IS DISTINCT FROM ${exceptInvoiceId}::text`

export async function zatcaUsage(ownerId: string, env: OnboardingEnv, exceptInvoiceId: string | null = null): Promise<number> {
  const res = await db.execute(sql`SELECT (${heldPlaces(ownerId, env, exceptInvoiceId)}) AS n`)
  return Number((res.rows[0] as { n: number }).n)
}

/** Credit already given on an invoice by other notes that are signed and not refused. Notes sent as a test do not count. */
const creditGiven = (originalId: string, exceptNoteId: string, env: OnboardingEnv) => sql`
  SELECT coalesce(sum(n.total), 0) FROM invoices n JOIN egs_units u ON u.id = n.egs_unit_id
   WHERE u.env = ${env} AND n.billing_reference_invoice_id = ${originalId} AND n.zatca_kind = 'credit-note' AND n.id <> ${exceptNoteId}
     AND n.zatca_status NOT IN ('not_required', 'draft', 'queued', 'rejected')`

export interface CreditCap {
  originalId: string
  /** Total of the invoice being credited, and of this note. */
  originalTotal: string
  noteTotal: string
  env: OnboardingEnv
}

const creditFits = (c: CreditCap, noteId: string) =>
  sql`(${creditGiven(c.originalId, noteId, c.env)}) + ${c.noteTotal}::numeric <= ${c.originalTotal}::numeric`

export async function withinCredit(c: CreditCap, noteId: string): Promise<boolean> {
  const res = await db.execute(sql`SELECT (${creditFits(c, noteId)}) AS fits`)
  return (res.rows[0] as { fits: boolean }).fits
}

export interface ClaimContext {
  egsUnitId: string
  credentialId: string
  invoiceId: string
  ownerId: string
  env: OnboardingEnv
  /** UUID of the refused (or test-environment) document this one replaces. */
  replacesUuid: string | null
  /** Its ZATCA status when it was read: if that has changed since, it is not signed. */
  fromStatus: string
  /** For a credit note: together with the others it may not exceed the invoice. */
  credit: CreditCap | null
  /** Free allowance for the month to enforce; null = none. */
  limit: number | null
}

/**
 * One statement, so it is atomic: lock the invoice, advance the EGS chain from
 * prevIcv only if it may still be signed and the account has a place left,
 * archive the document being replaced, then stamp the invoice. The lock makes a
 * delete or a change to draft wait, or makes us see it: a counter value is never
 * used up without its document. Concurrent callers serialize on the egs_units
 * row; the loser sees last_icv moved and gets 0 rows, so two invoices cannot take
 * the last free place, nor two notes the last of the credit.
 *
 * issue_date stays the user's (it decides the VAT month); the e-invoice's own
 * date and time are issue_date_ksa and issue_time_ksa.
 */
export async function claimChain(x: ClaimContext, c: ChainClaim): Promise<boolean> {
  const iso = (d: Date | null) => (d ? d.toISOString() : null)
  const res = await db.execute(sql`
    WITH doc AS MATERIALIZED (
      SELECT i.id FROM invoices i LEFT JOIN egs_units u ON u.id = i.egs_unit_id
       WHERE i.id = ${x.invoiceId}
         AND i.zatca_uuid IS NOT DISTINCT FROM ${x.replacesUuid}::uuid
         AND i.zatca_status = ${x.fromStatus}::zatca_status
         AND ((i.icv IS NULL AND i.zatca_status IN ('not_required', 'draft', 'queued'))
           OR i.zatca_status = 'rejected'
           OR u.env <> ${x.env}::zatca_env)
         FOR UPDATE OF i
    ), chain AS (
      UPDATE egs_units
         SET last_icv = ${c.icv}, last_pih = ${c.invoiceHash}, updated_at = now()
       WHERE id = ${x.egsUnitId}
         AND status = 'active'
         AND active_credential_id = ${x.credentialId}
         AND last_icv = ${c.prevIcv}
         AND EXISTS (SELECT 1 FROM doc)
         AND ${x.credit ? creditFits(x.credit, x.invoiceId) : sql`true`}
         AND (${x.limit}::int IS NULL OR (${heldPlaces(x.ownerId, x.env, x.invoiceId)}) < ${x.limit}::int)
      RETURNING id
    ), replaced AS (
      INSERT INTO zatca_replaced_documents
             (id, invoice_id, egs_unit_id, icv, pih, zatca_uuid, invoice_hash, signed_xml_key, status, last_error, signed_at)
      SELECT ${crypto.randomUUID()}, id, egs_unit_id, icv, pih, zatca_uuid, invoice_hash, signed_xml_key, zatca_status, zatca_last_error, signed_at
        FROM invoices
       WHERE id = ${x.invoiceId} AND icv IS NOT NULL AND EXISTS (SELECT 1 FROM chain)
    )
    UPDATE invoices
       SET egs_unit_id = ${x.egsUnitId},
           zatca_kind = ${c.kind},
           zatca_subtype = ${c.subtype},
           invoice_type_name = ${c.invoiceTypeName},
           zatca_uuid = ${c.uuid},
           icv = ${c.icv},
           pih = ${c.pih},
           invoice_hash = ${c.invoiceHash},
           qr_payload = ${c.qrPayload},
           signed_xml_key = ${c.signedXmlKey},
           cleared_xml_key = NULL,
           cleared_xml_pending = NULL,
           issue_date_ksa = ${c.issueDateKsa},
           issue_time_ksa = ${c.issueTimeKsa},
           supply_date = ${c.supplyDate},
           zatca_parties = ${JSON.stringify(c.parties)}::jsonb,
           zatca_status = 'signed',
           zatca_last_error = NULL,
           signed_at = ${iso(c.signedAt)},
           reported_at = NULL,
           report_due_at = ${iso(c.reportDueAt)},
           updated_at = now()
     WHERE id = ${x.invoiceId} AND EXISTS (SELECT 1 FROM chain)
    RETURNING id`)
  if (res.rows.length === 1) return true
  // The database driver repeats a request whose answer was lost, and the repeat
  // finds the chain already moved. The position is ours if the invoice says so.
  const [row] = await db.select({ uuid: invoices.zatcaUuid, icv: invoices.icv }).from(invoices).where(eq(invoices.id, x.invoiceId)).limit(1)
  return row?.uuid === c.uuid && row.icv === c.icv
}

const PENDING = ['signed', 'pending_clearance'] as const

/**
 * Record one answer from ZATCA. The Retry button and the hourly job may send the
 * same document at once, so an answer never replaces an acceptance, and never
 * touches an invoice that has since been signed again.
 */
export async function saveOutcome(egsUnitId: string, invoiceId: string, zatcaUuid: string, o: IssueOutcome): Promise<{ newlyRefusedCertificate: boolean }> {
  const accepted = o.status !== 'signed' && o.status !== 'pending_clearance' && o.status !== 'rejected'
  const from = accepted ? [...PENDING, 'rejected' as const] : [...PENDING]
  const [, , unit] = await db.batch([
    db
      .update(invoices)
      .set({
        zatcaStatus: o.status,
        zatcaLastError: o.lastError ?? null,
        ...(o.reportedAt ? { reportedAt: o.reportedAt } : {}),
        ...(o.clearedXmlKey ? { clearedXmlKey: o.clearedXmlKey, clearedXmlPending: null } : {}),
        ...(o.clearedXmlPending ? { clearedXmlPending: o.clearedXmlPending } : {}),
        ...(o.qrPayload ? { qrPayload: o.qrPayload } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(invoices.id, invoiceId), eq(invoices.zatcaUuid, zatcaUuid), inArray(invoices.zatcaStatus, from))),
    db.insert(zatcaSubmissions).values({
      id: crypto.randomUUID(),
      invoiceId,
      egsUnitId,
      endpoint: o.endpoint,
      attempt: o.attempt,
      httpStatus: o.httpStatus,
      status: o.submissionStatus || null,
      warnings: o.warnings,
      errors: o.errors,
      requestedAt: o.requestedAt,
      respondedAt: o.respondedAt,
    }),
    // A 401 stops new signatures until the certificate is renewed; any verdict on a document clears it.
    o.credentialRejected
      ? db.update(egsUnits).set({ credentialRejectedAt: o.respondedAt }).where(and(eq(egsUnits.id, egsUnitId), isNull(egsUnits.credentialRejectedAt))).returning({ id: egsUnits.id })
      : db
          .update(egsUnits)
          .set({ credentialRejectedAt: null })
          .where(and(eq(egsUnits.id, egsUnitId), isNotNull(egsUnits.credentialRejectedAt), sql`${accepted || o.status === 'rejected'}`))
          .returning({ id: egsUnits.id }),
  ])
  return { newlyRefusedCertificate: o.credentialRejected && unit.length > 0 }
}

/** Tries of the current document that got no verdict from ZATCA. Only for a document still waiting for one. */
export async function failedTries(invoiceId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(zatcaSubmissions)
    .innerJoin(invoices, eq(invoices.id, zatcaSubmissions.invoiceId))
    .where(and(eq(zatcaSubmissions.invoiceId, invoiceId), sql`${zatcaSubmissions.requestedAt} >= ${invoices.signedAt}`))
  return row?.n ?? 0
}

/** Remembers a failure on a waiting invoice until ZATCA's next answer. False = it was already noted. */
export async function noteFailure(invoiceId: string, code: string): Promise<boolean> {
  const rows = await db
    .update(invoices)
    .set({ zatcaLastError: sql`coalesce(${invoices.zatcaLastError}, '{}'::jsonb) || jsonb_build_object('noted', ${code}::text)` })
    .where(and(eq(invoices.id, invoiceId), sql`coalesce(${invoices.zatcaLastError} ->> 'noted', '') <> ${code}`))
    .returning({ id: invoices.id })
  return rows.length > 0
}

/** A queued invoice that cannot be sent as it is waits for the user, with the reason. */
export async function unqueue(invoiceId: string, code: string): Promise<void> {
  await db
    .update(invoices)
    .set({ zatcaStatus: 'draft', zatcaLastError: { codes: [code], messages: [], retryable: false, httpStatus: 0 }, updatedAt: new Date() })
    .where(and(eq(invoices.id, invoiceId), eq(invoices.zatcaStatus, 'queued'), isNull(invoices.icv)))
}

export async function submissionCount(invoiceId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(zatcaSubmissions)
    .where(eq(zatcaSubmissions.invoiceId, invoiceId))
  return row?.n ?? 0
}

/** The active production credential of an EGS unit, decrypted for signing. */
export async function loadSigningCredential(egsUnitId: string, credentialId: string): Promise<SigningCredential> {
  const [row] = await db
    .select()
    .from(zatcaCredentials)
    .where(and(eq(zatcaCredentials.id, credentialId), eq(zatcaCredentials.egsUnitId, egsUnitId)))
    .limit(1)
  if (!row || row.revokedAt) throw new Error('EGS credential not found')
  const secrets = await openCredentialSecrets(row.id, row, keyRingFromProcessEnv())
  return {
    certificateB64: row.certificateB64,
    notAfter: row.notAfter,
    privateKey: privateKeyFromPem(secrets.privateKeyPem),
    binarySecurityToken: secrets.binarySecurityToken,
    secret: secrets.secret,
  }
}
