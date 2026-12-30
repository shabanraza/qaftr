/**
 * Google Analytics events for the ZATCA steps a user takes in the browser. What
 * the hourly job sends is not seen here (docs/ANALYTICS.md). Categories only:
 * no names, numbers, amounts or invoice ids.
 */
import { readConsent } from '#/lib/analytics/consent'
import { track } from '#/lib/analytics/track'
import type { AnalyticsEventName, AnalyticsEvents } from '#/lib/analytics/track'
import type { DocumentKind } from './document-kind'
import type { OnboardingEnv } from './onboarding'

/** Every error code that may be sent; anything else becomes OTHER. */
export const ERROR_CODES = [
  'SELLER_NOT_READY', 'OTP_INVALID', 'INDUSTRY_REQUIRED', 'OTP_REJECTED', 'CSR_REJECTED', 'COMPLIANCE_CHECK_FAILED', 'PRODUCTION_CSID_FAILED',
  'ZATCA_UNAVAILABLE', 'RENEWAL_NOT_POSSIBLE', 'EGS_ALREADY_ACTIVE', 'EGS_NOT_ONBOARDED', 'BUYER_NOT_READY', 'INVOICE_TOTALS_MISMATCH',
  'LINE_TOTALS_MISMATCH', 'CHAIN_BUSY', 'INVOICE_INVALID', 'SIGNATURE_CHECK_FAILED', 'ISSUE_DATE_IN_FUTURE', 'CERT_EXPIRED', 'RECONNECT_REQUIRED',
  'VAT_NUMBER_CHANGED', 'INVOICE_ALREADY_SIGNED', 'INVOICE_NOT_RETRYABLE', 'INVOICE_NOT_NOTEABLE', 'CREDIT_EXCEEDS_INVOICE', 'INTERNAL_ERROR',
] as const
export type ZatcaErrorCode = (typeof ERROR_CODES)[number] | 'OTHER'

const messageOf = (e: unknown) => (e instanceof Error ? e.message : '')
const errorCode = (e: unknown): ZatcaErrorCode => ERROR_CODES.find((code) => code === messageOf(e)) ?? 'OTHER'

/** Unlike the other events, not even a cookieless one is sent before the visitor accepts. */
function send<TEvent extends AnalyticsEventName>(event: TEvent, params: AnalyticsEvents[TEvent]) {
  if (readConsent() === 'granted') track(event, params)
}

export interface SentDocument {
  env: OnboardingEnv
  type: 'standard' | 'simplified'
  kind: DocumentKind | null
  /** Automatic: the page sent a queued invoice by itself. */
  trigger: 'automatic' | 'manual'
}

const about = (d: SentDocument) => ({
  environment: d.env,
  invoice_type: d.type === 'standard' ? ('full' as const) : ('simplified' as const),
  document: d.kind === 'credit-note' ? ('credit_note' as const) : d.kind === 'debit-note' ? ('debit_note' as const) : ('invoice' as const),
})

const RESULT = {
  cleared: 'cleared',
  cleared_with_warnings: 'cleared_with_warnings',
  reported: 'reported',
  reported_with_warnings: 'reported_with_warnings',
  rejected: 'refused',
} as const

/** Runs one send and records how it ended. */
export async function trackSend<T extends { status: string }>(d: SentDocument, run: () => Promise<T>): Promise<T> {
  let answer: T
  try {
    answer = await run()
  } catch (e) {
    if (messageOf(e) !== 'ZATCA_FREE_LIMIT') send('zatca_send_result', { ...about(d), trigger: d.trigger, result: 'not_sent', error_code: errorCode(e) })
    throw e
  }
  send('zatca_send_result', { ...about(d), trigger: d.trigger, result: RESULT[answer.status as keyof typeof RESULT] ?? 'unavailable' })
  return answer
}

export const trackResendClick = (d: Omit<SentDocument, 'trigger'>) => send('zatca_resend_click', about({ ...d, trigger: 'manual' }))

export const trackLimitReached = (env: OnboardingEnv) => send('zatca_limit_reached', { environment: env })

/** Runs a connection or a certificate renewal and records how it ended. */
export async function trackConnection<T>(env: OnboardingEnv, mode: 'connect' | 'renew', run: () => Promise<T>): Promise<T> {
  send('zatca_connect_start', { environment: env, mode })
  try {
    const result = await run()
    send('zatca_connect_success', { environment: env, mode })
    return result
  } catch (e) {
    send('zatca_connect_failed', { environment: env, mode, error_code: errorCode(e) })
    throw e
  }
}
