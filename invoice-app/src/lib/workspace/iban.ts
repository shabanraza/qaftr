/** As stored: no spaces or dashes, capital letters. */
export function normalizeIban(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase()
}

/** SA + 22 digits with a valid checksum (ISO 13616, mod 97). */
export function isSaudiIban(value: string): boolean {
  const iban = normalizeIban(value)
  if (!/^SA\d{22}$/.test(iban)) return false
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55))
  let rest = 0
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97
  return rest === 1
}

export function formatIban(value: string): string {
  return normalizeIban(value).replace(/(.{4})(?=.)/g, '$1 ')
}
