/** The plan rules the API enforces. Server-only. */
import { TRPCError } from '@trpc/server'
import { and, eq, gte, sql } from 'drizzle-orm'
import { db } from '#/db'
import { entitlements, invoices } from '#/db/schema'
import { hasActivePro } from '#/lib/zatca/allowance'
import { FREE_INVOICE_LIMIT, startOfCurrentMonth } from './free-plan'

export async function ownerIsPro(ownerId: string): Promise<boolean> {
  const [row] = await db.select().from(entitlements).where(eq(entitlements.ownerId, ownerId)).limit(1)
  return hasActivePro(row) ?? false
}

/** Every way to save an invoice calls this first. Credit and debit notes take no place. */
export async function requireInvoicePlace(ownerId: string): Promise<void> {
  if (await ownerIsPro(ownerId)) return
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(invoices)
    .where(
      and(
        eq(invoices.ownerId, ownerId),
        gte(invoices.createdAt, startOfCurrentMonth()),
        sql`coalesce(${invoices.zatcaKind}, 'invoice') = 'invoice'`,
      ),
    )
  if ((row?.count ?? 0) >= FREE_INVOICE_LIMIT) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'FREE_INVOICE_LIMIT' })
  }
}
