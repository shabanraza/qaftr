/**
 * Automatic sending. A saved invoice of a connected business is queued; the
 * invoice page sends it at once, and the hourly job sends any the page did not
 * (tab closed, connection lost). Server-only.
 */
import { and, eq } from 'drizzle-orm'
import { db } from '#/db'
import { egsUnits } from '#/db/schema'
import { reportZatcaFailure } from '#/lib/observability/server'
import { resolveZatcaEnv } from './egs-records'

/**
 * ZATCA status for a new invoice of a connected business: queued, or 'draft'
 * (waits for the user to press Send) when automatic sending is off. Never fails
 * the save: Phase 1 invoicing does not depend on ZATCA.
 */
export async function initialZatcaStatus(businessId: string, status: string): Promise<'queued' | 'draft' | 'not_required'> {
  const env = resolveZatcaEnv(process.env)
  if (!env || status === 'draft') return 'not_required'
  try {
    const [unit] = await db
      .select({ autoSend: egsUnits.autoSend })
      .from(egsUnits)
      .where(and(eq(egsUnits.businessId, businessId), eq(egsUnits.env, env), eq(egsUnits.status, 'active')))
      .limit(1)
    return !unit ? 'not_required' : unit.autoSend ? 'queued' : 'draft'
  } catch (e) {
    console.error('[zatca] could not check automatic sending', (e as Error).message)
    reportZatcaFailure({ step: 'queue', code: 'AUTO_SEND_CHECK_FAILED', env, error: e })
    return 'not_required'
  }
}
