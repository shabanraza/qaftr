/** Same form for what is typed and what is stored: digits, separators, letter case, Arabic variants. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/(\d)[,٬](?=\d)/g, '$1')
    .replace(/٫/g, '.')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
}

/** True when every typed word appears in one of the fields. */
export function matchesSearch(query: string, fields: Array<string | null | undefined>): boolean {
  const text = normalize(fields.filter(Boolean).join(' '))
  return normalize(query)
    .split(/\s+/)
    .every((word) => text.includes(word))
}
