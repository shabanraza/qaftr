/** The free plan: 3 invoices a month. Pro has no limit. */
export const FREE_INVOICE_LIMIT = 3

/** Usage starts again on the first day of each calendar month, in the server's time zone (UTC in production). */
export function startOfCurrentMonth(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), 1)
}
