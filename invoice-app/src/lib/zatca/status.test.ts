import { describe, expect, it } from 'vitest'
import { buildZatcaStatus } from './status'

const business = {
  nameAr: 'شركة الاختبار',
  vatNumber: '300000000000003',
  crNumber: '1010010000',
  street: 'King Fahd Rd',
  buildingNumber: '1234',
  district: 'Olaya',
  city: 'Riyadh',
  postalCode: '12345',
}

const unit = {
  id: 'egs_1',
  status: 'active' as const,
  commonName: 'EGS1',
  egsSerial: '1-Qaftr|2-1|3-abc',
  certNotAfter: new Date('2027-01-01'),
  vatNumber: '300000000000003',
  credentialRejectedAt: null,
  createdAt: new Date('2026-11-01'),
}

const now = new Date('2026-12-01')

describe('buildZatcaStatus', () => {
  it('reports no business and no unit', () => {
    const s = buildZatcaStatus({ env: 'sandbox', business: undefined, entitlement: undefined, unit: undefined, used: 0 })
    expect(s).toMatchObject({ env: 'sandbox', gate: null, hasBusiness: false, sellerReady: false, unit: null })
    expect(s.sandboxOtp).toBeTruthy()
  })

  it('lets a free account connect outside the sandbox, with its allowance, and hides the sandbox OTP', () => {
    const s = buildZatcaStatus({ env: 'simulation', business, entitlement: undefined, unit: undefined, used: 0 })
    expect(s.gate).toBeNull()
    expect(s.allowance).toEqual({ used: 0, limit: 3 })
    expect(s.sandboxOtp).toBeNull()
  })

  it('returns the active unit and seller readiness', () => {
    const s = buildZatcaStatus({ env: 'sandbox', business, entitlement: { plan: 'pro', status: 'active' }, unit, used: 9, now })
    expect(s.hasBusiness).toBe(true)
    expect(s.unit).toEqual(unit)
    expect(s.allowance).toEqual({ used: 9, limit: null })
    expect(s.problem).toBeNull()
  })

  it('closes production to a business that is not on the list, but never to one already connected', () => {
    const s = (over: object) => buildZatcaStatus({ env: 'production', business, entitlement: undefined, unit: undefined, used: 0, now, ...over })
    expect(s({ vars: {} }).gate).toBe('ZATCA_NOT_OPEN')
    expect(s({ vars: { ZATCA_PRODUCTION_VAT_NUMBERS: business.vatNumber } }).gate).toBeNull()
    expect(s({ vars: {}, unit }).gate).toBeNull()
    expect(s({ vars: {}, env: 'simulation' }).gate).toBeNull()
  })

  it('ignores a unit when ZATCA is disabled', () => {
    const s = buildZatcaStatus({ env: null, business, entitlement: undefined, unit, used: 0 })
    expect(s).toMatchObject({ gate: 'ZATCA_DISABLED', unit: null, sandboxOtp: null })
  })
})
