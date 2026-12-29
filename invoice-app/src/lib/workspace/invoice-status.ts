import { todayInSaudi } from '#/lib/sa/format'

/**
 * Shared status badge color tokens for invoice status badges.
 * Used consistently across workspace list views and detail pages.
 */
export const invoiceStatusTone: Record<string, string> = {
  draft: 'border-border bg-background text-muted-foreground',
  unpaid: 'border-[var(--qaftr-gold)]/40 bg-[var(--qaftr-gold)]/10 text-primary',
  paid: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  overdue: 'border-rose-200 bg-rose-50 text-rose-700',
}

export function renderInvoiceStatus(status: string, lang: 'ar' | 'en'): string {
  if (lang === 'ar') {
    if (status === 'paid') return 'مدفوعة'
    if (status === 'overdue') return 'متأخرة'
    if (status === 'draft') return 'مسودة'
    return 'غير مدفوعة'
  }
  if (status === 'paid') return 'Paid'
  if (status === 'overdue') return 'Overdue'
  if (status === 'draft') return 'Draft'
  return 'Unpaid'
}

/**
 * Status as shown to the user: an unpaid invoice past its due date reads as
 * overdue. Computed on read so listing invoices never needs a DB write.
 */
export function withEffectiveStatus<T extends { status: string; dueDate: Date | string | null }>(
  invoice: T,
  now: Date = new Date(),
): T {
  if (invoice.status !== 'unpaid' || !invoice.dueDate) return invoice
  // The due date is a whole day in Saudi Arabia: overdue starts the day after.
  const dueDay = todayInSaudi(new Date(invoice.dueDate))
  return dueDay < todayInSaudi(now) ? { ...invoice, status: 'overdue' } : invoice
}
