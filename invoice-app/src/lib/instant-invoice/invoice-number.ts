import { parseLocaleDecimal } from '@zatca/shared'

/** The number after "INV-": digits in either script; null when empty or zero. */
export function parseInvoiceNumber(raw: string): number | null {
  const n = parseLocaleDecimal(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

export const padInvoiceNumber = (n: number) => String(n).padStart(3, '0')

/**
 * The number for an invoice made before signing up. The customer may already
 * hold the PDF, so it keeps its number unless the account has passed it.
 */
export function numberForSavedInvoice(next: number, requested: number | undefined): number {
  return Math.max(next, requested ?? 0)
}
