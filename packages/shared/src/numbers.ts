const toAscii = (raw: string) =>
  raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[,\s٬]/g, "")
    .replace(/٫/g, ".");

/**
 * Parses a decimal typed by a user in Latin, Arabic-Indic (٠-٩) or Persian
 * (۰-۹) digits, with the Arabic decimal (٫) and thousands (٬) separators,
 * commas or spaces as grouping: "١٬٠٠٠٫٥٠" → 1000.5. NaN for anything else.
 */
export function parseLocaleDecimal(raw: string): number {
  const ascii = toAscii(raw);
  return /^-?(\d+\.?\d*|\.\d+)$/.test(ascii) ? Number(ascii) : Number.NaN;
}

/**
 * False when a unit price has more than two decimals. ZATCA sets no limit on them
 * (XML Implementation Standard v1.2, §7.3), but prices are saved with two, so a
 * finer one would be rounded and the line would no longer add up.
 */
export function priceDecimalsOk(raw: string): boolean {
  const ascii = toAscii(raw);
  return !/\.\d*$/.test(ascii) || ascii.split(".")[1]!.replace(/0+$/, "").length <= 2;
}
