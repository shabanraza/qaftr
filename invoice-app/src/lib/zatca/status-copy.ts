/** What each ZATCA status is called, for the invoice page and the invoice list. */
import type { MarketingLang } from '#/lib/marketing/lang'
import type { STATUS_TONE } from '#/lib/workspace/status-tone'
import { isUnsent } from './document-kind'

type Tone = keyof typeof STATUS_TONE
interface StatusCopy {
  ar: string
  en: string
  /** Short form for the list. */
  short: { ar: string; en: string }
  tone: Tone
}

const NOT_SENT: StatusCopy = {
  ar: 'لم تُرسل إلى هيئة الزكاة بعد',
  en: 'Not sent to ZATCA yet',
  short: { ar: 'لم تُرسل للهيئة', en: 'Not sent to ZATCA' },
  tone: 'neutral',
}

export const ZATCA_STATUS: Record<string, StatusCopy> = {
  not_required: NOT_SENT,
  draft: NOT_SENT,
  queued: { ar: 'جارٍ الإرسال إلى هيئة الزكاة', en: 'Being sent to ZATCA', short: { ar: 'قيد الإرسال', en: 'Sending to ZATCA' }, tone: 'waiting' },
  signed: {
    ar: 'موقّعة وبانتظار الإرسال إلى الهيئة',
    en: 'Signed, waiting to be reported to ZATCA',
    short: { ar: 'بانتظار الهيئة', en: 'Waiting for ZATCA' },
    tone: 'waiting',
  },
  pending_clearance: {
    ar: 'موقّعة وبانتظار اعتماد الهيئة',
    en: 'Signed, waiting for ZATCA clearance',
    short: { ar: 'بانتظار الهيئة', en: 'Waiting for ZATCA' },
    tone: 'waiting',
  },
  reported: { ar: 'أُبلغت بها هيئة الزكاة', en: 'Reported to ZATCA', short: { ar: 'أُبلغت الهيئة', en: 'Reported' }, tone: 'good' },
  reported_with_warnings: {
    ar: 'أُبلغت بها الهيئة مع ملاحظات',
    en: 'Reported to ZATCA with warnings',
    short: { ar: 'أُبلغت مع ملاحظات', en: 'Reported, warnings' },
    tone: 'good',
  },
  cleared: { ar: 'اعتمدتها هيئة الزكاة', en: 'Cleared by ZATCA', short: { ar: 'معتمدة', en: 'Cleared' }, tone: 'good' },
  cleared_with_warnings: {
    ar: 'اعتمدتها الهيئة مع ملاحظات',
    en: 'Cleared by ZATCA with warnings',
    short: { ar: 'معتمدة مع ملاحظات', en: 'Cleared, warnings' },
    tone: 'good',
  },
  rejected: { ar: 'رفضتها هيئة الزكاة', en: 'Rejected by ZATCA', short: { ar: 'رفضتها الهيئة', en: 'Rejected by ZATCA' }, tone: 'bad' },
}

/** The same steps in ZATCA's test environment: never to be mistaken for the real thing. */
const TEST_STATUS: Record<string, StatusCopy> = {
  not_required: {
    ar: 'لم تُرسل إلى بيئة الاختبار لدى هيئة الزكاة بعد',
    en: 'Not sent to ZATCA’s test environment yet',
    short: { ar: 'تجربة: لم تُرسل', en: 'Test: not sent' },
    tone: 'neutral',
  },
  queued: {
    ar: 'جارٍ الإرسال إلى بيئة الاختبار لدى هيئة الزكاة',
    en: 'Being sent to ZATCA’s test environment',
    short: { ar: 'تجربة: قيد الإرسال', en: 'Test: sending' },
    tone: 'waiting',
  },
  signed: {
    ar: 'تجربة: بانتظار بيئة الاختبار لدى هيئة الزكاة',
    en: 'Test only: waiting for ZATCA’s test environment',
    short: { ar: 'تجربة: بانتظار الرد', en: 'Test: waiting' },
    tone: 'waiting',
  },
  reported: {
    ar: 'تجربة فقط: أُبلغت في بيئة الاختبار، ولم تُرسل إلى هيئة الزكاة فعلياً',
    en: 'Test only: reported in ZATCA’s test environment, not to ZATCA itself',
    short: { ar: 'تجربة: أُبلغت', en: 'Test: reported' },
    tone: 'info',
  },
  cleared: {
    ar: 'تجربة فقط: اعتُمدت في بيئة الاختبار، ولم تعتمدها هيئة الزكاة فعلياً',
    en: 'Test only: cleared in ZATCA’s test environment, not by ZATCA itself',
    short: { ar: 'تجربة: معتمدة', en: 'Test: cleared' },
    tone: 'info',
  },
  rejected: {
    ar: 'تجربة: رُفضت في بيئة الاختبار لدى هيئة الزكاة',
    en: 'Test only: rejected in ZATCA’s test environment',
    short: { ar: 'تجربة: مرفوضة', en: 'Test: rejected' },
    tone: 'bad',
  },
}
const SAME_TEST: Record<string, string> = {
  draft: 'not_required',
  pending_clearance: 'signed',
  reported_with_warnings: 'reported',
  cleared_with_warnings: 'cleared',
}

export function zatcaStatusCopy(status: string, test = false): StatusCopy {
  if (test) return TEST_STATUS[SAME_TEST[status] ?? status] ?? TEST_STATUS.not_required!
  return ZATCA_STATUS[status] ?? NOT_SENT
}

const LIMIT_BADGE = { ar: 'لم تُرسل: حد الخطة المجانية', en: 'Not sent: free plan limit' }

/** Badge for the invoice list; null for invoices that have nothing to do with ZATCA. */
export function zatcaBadge(
  doc: { zatcaStatus: string; zatcaLastError?: unknown; zatcaTest?: boolean },
  lang: MarketingLang,
): { label: string; tone: Tone } | null {
  const waitsForUser = isUnsent(doc.zatcaStatus) && doc.zatcaStatus !== 'queued'
  // Saved before the business connected, or still a draft.
  if (doc.zatcaStatus === 'not_required' && !doc.zatcaLastError) return null
  const codes = (doc.zatcaLastError as { codes?: unknown } | null | undefined)?.codes
  if (waitsForUser && Array.isArray(codes) && codes.includes('ZATCA_FREE_LIMIT')) return { label: LIMIT_BADGE[lang], tone: 'bad' }
  const s = zatcaStatusCopy(doc.zatcaStatus, doc.zatcaTest)
  return { label: s.short[lang], tone: waitsForUser ? 'bad' : s.tone }
}

/** What to do about the refusals a shop owner can cause; others show ZATCA's own message. */
const REFUSAL: Record<string, { ar: string; en: string }> = {
  'BR-KSA-44': {
    ar: 'الرقم الضريبي للعميل غير صحيح. صحّحه في صفحة العملاء.',
    en: 'The customer’s VAT number is wrong. Correct it on the Customers page.',
  },
  'BR-KSA-63': { ar: 'عنوان العميل ناقص. أكمله في صفحة العملاء.', en: 'The customer’s address is incomplete. Complete it on the Customers page.' },
  'BR-KSA-14': { ar: 'رقم هوية العميل غير صحيح. صحّحه في صفحة العملاء.', en: 'The customer’s ID number is wrong. Correct it on the Customers page.' },
  'BR-KSA-81': { ar: 'أضف الرقم الضريبي للعميل أو رقم هوية آخر.', en: 'Add the customer’s VAT number or another ID.' },
  'BR-KSA-08': { ar: 'رقم السجل التجاري لمنشأتك غير صحيح. صحّحه في الإعدادات.', en: 'Your CR number is wrong. Correct it in Settings.' },
  'BR-KSA-09': { ar: 'عنوان منشأتك ناقص. أكمله في الإعدادات.', en: 'Your business address is incomplete. Complete it in Settings.' },
  'BR-KSA-37': { ar: 'رقم مبنى منشأتك يجب أن يكون ٤ أرقام.', en: 'Your building number must have 4 digits.' },
  'BR-KSA-39': { ar: 'الرقم الضريبي لمنشأتك غير صحيح. صحّحه في الإعدادات.', en: 'Your VAT number is wrong. Correct it in Settings.' },
  'BR-KSA-66': { ar: 'الرمز البريدي لمنشأتك يجب أن يكون ٥ أرقام.', en: 'Your postal code must have 5 digits.' },
}

export function refusalText(m: { code: string; message?: string }, lang: MarketingLang): string {
  return REFUSAL[m.code]?.[lang] ?? (m.message || m.code)
}
