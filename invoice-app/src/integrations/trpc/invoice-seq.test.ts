import { describe, expect, it, vi } from 'vitest'
import { DrizzleQueryError } from 'drizzle-orm/errors'

vi.mock('#/db', () => ({ db: {} }))
const { isUniqueViolation } = await import('./invoice-seq')

const duplicate = Object.assign(new Error('duplicate key'), { code: '23505' })

describe('isUniqueViolation', () => {
  it('sees a taken invoice number through the error Drizzle wraps it in, so the save retries', () => {
    expect(isUniqueViolation(new DrizzleQueryError('insert', [], duplicate))).toBe(true)
    expect(isUniqueViolation(duplicate)).toBe(true)
  })

  it('does not retry other errors', () => {
    expect(isUniqueViolation(new DrizzleQueryError('insert', [], new Error('timeout')))).toBe(false)
    expect(isUniqueViolation(null)).toBe(false)
  })
})
