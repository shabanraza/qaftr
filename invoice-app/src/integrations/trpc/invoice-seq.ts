import { and, eq, sql } from "drizzle-orm";
import { db } from "#/db";
import { businesses, invoices } from "#/db/schema";

/**
 * Next invoice number for a business. Numbers of deleted invoices are never
 * reused: a customer may already hold that invoice. Callers retry on a unique
 * violation when two saves race for the same number.
 */
export async function nextInvoiceSeq(businessId: string): Promise<number> {
  // One statement, so a delete running at the same time cannot fall between two reads.
  const [row] = await db
    .select({
      deleted: businesses.lastDeletedInvoiceSeq,
      highest: sql<number>`coalesce((select max(${invoices.seqNumber}) from ${invoices} where ${invoices.businessId} = ${businessId}), 0)`.mapWith(Number),
    })
    .from(businesses)
    .where(eq(businesses.id, businessId))
    .limit(1);
  return Math.max(row?.highest ?? 0, row?.deleted ?? 0) + 1;
}

/** Another save took the same number first. Drizzle wraps the Postgres error in `cause`. */
export function isUniqueViolation(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const { code, cause } = err as { code?: unknown; cause?: unknown };
  return code === "23505" || isUniqueViolation(cause);
}

/** Call before deleting an invoice: if the delete then fails, no number is lost or reused. */
export async function retireInvoiceSeq(p: { businessId: string; ownerId: string; seqNumber: number }): Promise<void> {
  await db
    .update(businesses)
    .set({ lastDeletedInvoiceSeq: sql`greatest(${businesses.lastDeletedInvoiceSeq}, ${p.seqNumber})` })
    .where(and(eq(businesses.id, p.businessId), eq(businesses.ownerId, p.ownerId)));
}
