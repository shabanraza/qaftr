import { parseLocaleDecimal } from '@zatca/shared'

/**
 * What number fields let through while typing or pasting. Arabic-Indic digits
 * and separators stay as typed; they are converted when the value is read.
 */
export function digitChars(raw: string): string {
  return raw.replace(/[^\d٠-٩۰-۹]/g, '')
}

/** The minus stays, so "-5" is marked as wrong instead of quietly becoming 5. */
export function amountChars(raw: string): string {
  return raw.replace(/[^\d٠-٩۰-۹.,٫٬-]/g, '')
}

export function phoneChars(raw: string): string {
  return raw.replace(/[^\d٠-٩۰-۹+() -]/g, '')
}

export function isAmount(raw: string, { aboveZero = false } = {}): boolean {
  // "1,5" would be read as 15, so a comma must sit between thousands.
  const commas = raw.replace(/٬/g, ',').replace(/٫/g, '.').replace(/[٠-٩۰-۹]/g, '0').trim()
  if (commas.includes(',') && !/^-?\d{1,3}(,\d{2,3})*,\d{3}(\.\d*)?$/.test(commas)) return false
  const value = parseLocaleDecimal(raw)
  return aboveZero ? value > 0 : value >= 0
}
