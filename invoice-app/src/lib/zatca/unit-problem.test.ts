import { describe, expect, it } from 'vitest'
import { unitProblem } from './unit-problem'

const now = new Date('2026-12-30T10:00:00Z')
const unit = { env: 'simulation' as const, vatNumber: '300000000000003', credentialRejectedAt: null, certNotAfter: new Date('2027-12-30') }

describe('unitProblem', () => {
  it('is ready with a live certificate for this business', () => {
    expect(unitProblem(unit, '300000000000003', now)).toBeNull()
  })
  it('stops on an expired or revoked certificate', () => {
    expect(unitProblem({ ...unit, certNotAfter: now }, '300000000000003', now)).toBe('CERT_EXPIRED')
    expect(unitProblem({ ...unit, credentialRejectedAt: now }, '300000000000003', now)).toBe('RECONNECT_REQUIRED')
  })
  it('stops when the business VAT number is no longer the one in the certificate, except in the sandbox', () => {
    expect(unitProblem(unit, '310000000000003', now)).toBe('VAT_NUMBER_CHANGED')
    expect(unitProblem({ ...unit, env: 'sandbox' }, '310000000000003', now)).toBeNull()
  })
})
