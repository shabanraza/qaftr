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
import { riyadhInstant } from './riyadh-time'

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
 * allowance.ts). signed_at is set once per document, so a retry never moves or adds one.
 */
const heldPlaces = (ownerId: string, env: OnboardingEnv, exceptInvoiceId: string | null) => sql`
  SELECT count(*)::int FROM invoices i JOIN egs_units u ON u.id = i.egs_unit_id
   WHERE i.owner_id = ${ownerId} AND u.env = ${env}
     AND coalesce(i.zatca_kind, 'invoice') = 'invoice'
     AND i.zatca_status NOT IN ('not_required', 'draft', 'queued', 'rejected')
     AND i.signed_at >= ${startOfCurrentMonth().toISOString()}::timestamp
     AND i.id IS DISTINCT FROM ${exceptInvoiceId}::text`

export async function zatcaUsage(ownerId: string, env: OnboardingEnv, exceptInvoiceId: string | null = null): Promise<number> {
  const res = await db.execute(sql`SELECT (${heldPlaces(ownerId, env, exceptInvoiceId)}) AS n`)
  return Number((res.rows[0] as { n: number }).n)
}

export interface ClaimContext {
  egsUnitId: string
  credentialId: string
  invoiceId: string
  ownerId: string
  env: OnboardingEnv
  /** UUID of the refused (or test-environment) document this one replaces. */
  replacesUuid: string | null
  /** Free allowance for the month to enforce; null = none. */
  limit: number | null
}

/**
 * One statement, so it is atomic: advance the EGS chain from prevIcv only if
 * the invoice may still be signed and the account has a place left, archive the
 * document being replaced, then stamp the invoice. Concurrent callers serialize
 * on the egs_units row; the loser sees last_icv moved and gets 0 rows, so two
 * invoices cannot take the last free place either.
 */
export async function claimChain(x: ClaimContext, c: ChainClaim): Promise<boolean> {
  const iso = (d: Date | null) => (d ? d.toISOString() : null)
  const res = await db.execute(sql`
    WITH chain AS (
      UPDATE egs_units
         SET last_icv = ${c.icv}, last_pih = ${c.invoiceHash}, updated_at = now()
       WHERE id = ${x.egsUnitId}
         AND status = 'active'
         AND active_credential_id = ${x.credentialId}
         AND last_icv = ${c.prevIcv}
         AND EXISTS (
           SELECT 1 FROM invoices i LEFT JOIN egs_units u ON u.id = i.egs_unit_id
            WHERE i.id = ${x.invoiceId}
              AND i.zatca_uuid IS NOT DISTINCT FROM ${x.replacesUuid}::uuid
              AND ((i.icv IS NULL AND i.zatca_status IN ('not_required', 'draft', 'queued'))
                OR i.zatca_status = 'rejected'
                OR u.env <> ${x.env}::zatca_env)
         )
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
           issue_date = ${riyadhInstant(c.issueDateKsa, c.issueTimeKsa)}::timestamp,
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
export async function saveOutcome(egsUnitId: string, invoiceId: string, zatcaUuid: string, o: IssueOutcome): Promise<void> {
  const accepted = o.status !== 'signed' && o.status !== 'pending_clearance' && o.status !== 'rejected'
  const from = accepted ? [...PENDING, 'rejected' as const] : [...PENDING]
  await db.batch([
    db
      .update(invoices)
      .set({
        zatcaStatus: o.status,
        zatcaLastError: o.lastError ?? null,
        ...(o.reportedAt ? { reportedAt: o.reportedAt } : {}),
        ...(o.clearedXmlKey ? { clearedXmlKey: o.clearedXmlKey } : {}),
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
      ? db.update(egsUnits).set({ credentialRejectedAt: o.respondedAt }).where(and(eq(egsUnits.id, egsUnitId), isNull(egsUnits.credentialRejectedAt)))
      : db
          .update(egsUnits)
          .set({ credentialRejectedAt: null })
          .where(and(eq(egsUnits.id, egsUnitId), isNotNull(egsUnits.credentialRejectedAt), sql`${accepted || o.status === 'rejected'}`)),
  ])
}

/** A queued invoice that cannot be sent as it is goes back to "not sent", with the reason. */
export async function unqueue(invoiceId: string, code: string): Promise<void> {
  await db
    .update(invoices)
    .set({ zatcaStatus: 'not_required', zatcaLastError: { codes: [code], messages: [], retryable: false, httpStatus: 0 }, updatedAt: new Date() })
    .where(and(eq(invoices.id, invoiceId), eq(invoices.zatcaStatus, 'queued')))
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
