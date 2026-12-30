import { expect, it, vi } from 'vitest'
import { ZatcaApiError } from '@zatca/shared/zatca-phase2'
import { OnboardingError } from './onboarding'

vi.mock('#/db', () => ({ db: {} }))
const { failureLevel, onboardingRules, outcomeFailure } = await import('./report')

const base = { status: 'signed', endpoint: 'reporting', httpStatus: 503, credentialRejected: false } as const
const tries = (failedTries: number) => ({ failedTries, newlyRefusedCertificate: false })

it('reports a refused invoice with ZATCA’s rule codes, never its words', () => {
  const lastError = { codes: ['BR-KSA-44'], messages: [{ code: 'BR-KSA-44', message: 'VAT 300000000000003 is wrong' }], retryable: false, httpStatus: 400 }
  expect(outcomeFailure({ ...base, status: 'rejected', httpStatus: 400, lastError }, tries(0))).toEqual({ step: 'send', code: 'INVOICE_REFUSED', rules: ['BR-KSA-44'] })
})

it('reports ZATCA as unavailable once, at the third failed try', () => {
  expect([1, 2, 3, 4, 20].map((n) => outcomeFailure(base, tries(n))?.code)).toEqual([undefined, undefined, 'ZATCA_UNAVAILABLE', undefined, undefined])
  expect(outcomeFailure({ ...base, status: 'pending_clearance', httpStatus: 0 }, tries(3))?.code).toBe('ZATCA_UNAVAILABLE')
  expect(outcomeFailure({ ...base, httpStatus: 429 }, tries(3))?.code).toBe('ZATCA_UNAVAILABLE')
  expect(outcomeFailure({ ...base, httpStatus: 403 }, tries(3))?.code).toBe('CALL_REFUSED')
})

it('reports a refused certificate once for the device', () => {
  const refused = { ...base, httpStatus: 401, credentialRejected: true }
  expect(outcomeFailure(refused, { failedTries: 3, newlyRefusedCertificate: true })?.code).toBe('CERTIFICATE_REFUSED')
  expect(outcomeFailure(refused, tries(3))).toBeNull()
})

it('reports a stamped copy that was not stored or never came', () => {
  const cleared = { ...base, status: 'cleared', endpoint: 'clearance', httpStatus: 200 } as const
  expect(outcomeFailure({ ...cleared, clearedXmlKey: 'k' }, tries(0))).toBeNull()
  expect(outcomeFailure({ ...cleared, clearedXmlPending: '<Invoice/>' }, tries(0))).toEqual({ step: 'stamped_copy', code: 'STAMPED_XML_NOT_STORED' })
  expect(outcomeFailure(cleared, tries(0))).toEqual({ step: 'stamped_copy', code: 'STAMPED_XML_MISSING' })
  // Clearance switched off by ZATCA: reported instead, so there is no stamped copy.
  expect(outcomeFailure({ ...base, status: 'reported', httpStatus: 200 }, tries(0))).toBeNull()
})

it('user mistakes are warnings, the free limit is nothing', () => {
  for (const code of ['OTP_INVALID', 'OTP_REJECTED', 'BUYER_NOT_READY', 'SELLER_NOT_READY', 'INVOICE_TOTALS_MISMATCH']) expect(failureLevel(code)).toBe('warning')
  for (const code of ['ZATCA_FREE_LIMIT', 'INVOICE_ALREADY_SIGNED', 'ISSUE_DATE_IN_FUTURE', 'RECONNECT_REQUIRED']) expect(failureLevel(code)).toBeNull()
  for (const code of ['SIGNATURE_CHECK_FAILED', 'INVOICE_INVALID', 'CSR_REJECTED', 'COMPLIANCE_CHECK_FAILED', 'UNEXPECTED']) expect(failureLevel(code)).toBe('error')
})

it('finds ZATCA’s codes in a refused connection', () => {
  const details = [{ document: 'standard-credit-note', codes: ['BR-KSA-44'] }]
  expect(onboardingRules(new OnboardingError('COMPLIANCE_CHECK_FAILED', { details }))).toEqual({ rules: ['BR-KSA-44'], kind: 'standard-credit-note' })
  const cause = (body: unknown) => new OnboardingError('CSR_REJECTED', { cause: new ZatcaApiError('m', 400, false, body) })
  expect(onboardingRules(cause({ errors: [{ code: 'Invalid-CSR', message: 'Noor' }] })).rules).toEqual(['Invalid-CSR'])
  expect(onboardingRules(cause({ code: 'Missing-OTP', message: 'Noor' })).rules).toEqual(['Missing-OTP'])
  // Missing fields of the business profile carry no document.
  expect(onboardingRules(new OnboardingError('SELLER_NOT_READY', { details: [{ field: 'city', code: 'REQUIRED' }] }))).toEqual({ rules: [] })
})
