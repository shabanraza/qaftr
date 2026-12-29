import { describe, expect, it } from 'vitest'
import { formatIban, isSaudiIban, normalizeIban } from './iban'

describe('Saudi IBAN', () => {
  it('accepts a valid number however it is typed', () => {
    expect(isSaudiIban('sa03 8000 0000 6080 1016 7519')).toBe(true)
    expect(normalizeIban('sa03 8000-0000 6080 1016 7519')).toBe('SA0380000000608010167519')
  })
  it('rejects a wrong digit, length or country', () => {
    for (const bad of ['SA0380000000608010167518', 'SA038000000060801016751', 'GB82WEST12345698765432', '']) expect(isSaudiIban(bad)).toBe(false)
  })
  it('groups by four for reading', () => {
    expect(formatIban('SA0380000000608010167519')).toBe('SA03 8000 0000 6080 1016 7519')
  })
})
