import { useEffect, useState } from 'react'
import { CheckCircle2Icon, CircleAlertIcon, ClockIcon, DownloadIcon, SendIcon } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { ZatcaNoteForm } from './ZatcaNoteForm'
import type { NoteInput, NoteLine } from './ZatcaNoteForm'
import type { MarketingLang } from '#/lib/marketing/lang'
import { getBillingCopy } from '#/lib/billing/copy'
import { trackLimitReached } from '#/lib/zatca/track-zatca'
import type { OnboardingEnv } from '#/lib/zatca/onboarding'
import { cn } from '#/lib/utils'
import { formatQty } from '#/lib/workspace/document-display'
import type { STATUS_TONE } from '#/lib/workspace/status-tone'
import { allowanceLeft } from '#/lib/zatca/allowance'
import type { ZatcaAllowance } from '#/lib/zatca/allowance'
import { isUnsent } from '#/lib/zatca/document-kind'
import { refusalText, zatcaStatusCopy } from '#/lib/zatca/status-copy'

export interface ZatcaInvoiceState {
  zatcaStatus: string
  icv: number | null
  zatcaSubtype: 'standard' | 'simplified' | null
  zatcaLastError: unknown
  zatcaKind?: string | null
  reportDueAt?: Date | null
  /** Sent, or to be sent, to ZATCA's test environment. */
  zatcaTest?: boolean
  clearedXmlMissing?: boolean
  /** Signed at some time, also as a test. */
  locked?: boolean
}

const TEXT = {
  ar: {
    title: 'الفوترة الإلكترونية (المرحلة الثانية)',
    send: 'إرسال إلى هيئة الزكاة',
    sending: 'جارٍ التوقيع والإرسال…',
    retry: 'إعادة الإرسال',
    icv: 'عدّاد الفاتورة',
    standard: 'فاتورة ضريبية (للشركات)',
    simplified: 'فاتورة ضريبية مبسطة',
    sendHint: 'بعد الإرسال لا يمكن تعديل الفاتورة أو حذفها؛ يُصحَّح الخطأ بإشعار دائن.',
    resend: 'تصحيح وإعادة الإرسال',
    resendHint: 'صحّح البيانات ثم أعد الإرسال. تُرسل الفاتورة كمستند جديد برقمها نفسه، ولا تُحسب مرة أخرى.',
    clearFirst: 'لا تُسلّم هذه الفاتورة للعميل قبل أن تعتمدها الهيئة.',
    late: 'مضت ٢٤ ساعة على إصدار هذه الفاتورة. ما زال الإبلاغ بها واجبًا، ونواصل المحاولة.',
    xml: 'تنزيل ملف XML',
    limit: (n: number) => `أرسلت ${formatQty(n, 'ar')} فواتير إلى هيئة الزكاة هذا الشهر، وهو حد الخطة المجانية (${formatQty(n, 'ar')} فواتير شهرياً). رقِّ إلى برو للإرسال بلا حد. يبدأ العدّ من جديد كل شهر.`,
    xmlMissing: 'نسخة الهيئة المختومة من هذه الفاتورة غير محفوظة لدينا. راسلنا على support@qaftr.com.',
    fixTotals: (total: string) => `تحديث الإجمالي إلى ${total}`,
    fixTotalsHint: 'قرّبت نسخة سابقة من قافتر الضريبة بطريقة أخرى، فاختلف الإجمالي بهللة عن حساب الهيئة. حدّثه، ثم أرسل الفاتورة.',
    codes: 'رموز الهيئة',
    creditNote: 'إصدار إشعار دائن أو مدين',
    errors: {
      BUYER_NOT_READY: 'بيانات العميل لفواتير الشركات ناقصة. أكملها من صفحة العملاء.',
      SELLER_NOT_READY: 'ملف المنشأة غير مكتمل للمرحلة الثانية.',
      INVOICE_TOTALS_MISMATCH: 'يختلف إجمالي هذه الفاتورة بهللة عن حساب الهيئة، ولا يُغيَّر إجمالي فاتورة مدفوعة؛ لذلك لا يمكن إرسالها.',
      LINE_TOTALS_MISMATCH: 'حُفظ سعر أحد البنود بمنزلتين عشريتين، فلم تعد الكمية × السعر تساوي إجمالي البند، ولا تقبل الهيئة ذلك. أصدر فاتورة جديدة بأسعار لا تزيد على منزلتين عشريتين.',
      EGS_NOT_ONBOARDED: 'اربط منشأتك بهيئة الزكاة أولًا من ملف المنشأة.',
      INVOICE_ALREADY_SIGNED: 'أُرسلت هذه الفاتورة بالفعل.',
      CHAIN_BUSY: 'تُرسَل فاتورة أخرى الآن. حاول بعد لحظات.',
      INVOICE_INVALID: 'في الفاتورة بيان لا تقبله الهيئة. راجع وصف البنود والكميات والأسعار.',
      SIGNATURE_CHECK_FAILED: 'تعذّر توقيع الفاتورة بشهادة الجهاز. جدّد الشهادة من الإعدادات.',
      ZATCA_FREE_LIMIT: 'لم تُرسل هذه الفاتورة لبلوغ حد الخطة المجانية الشهري.',
      CLEARED_XML_MISSING: 'نسخة الهيئة المختومة من هذه الفاتورة غير محفوظة لدينا. راسلنا على support@qaftr.com.',
      ISSUE_DATE_IN_FUTURE: 'تاريخ الفاتورة في المستقبل. تُرسل في يومها.',
      CERT_EXPIRED: 'انتهت شهادة الجهاز. جدّدها من الإعدادات.',
      RECONNECT_REQUIRED: 'لم تعد الهيئة تقبل شهادة الجهاز. جدّدها من الإعدادات.',
      VAT_NUMBER_CHANGED: 'تغيّر الرقم الضريبي لمنشأتك. أعد الربط من الإعدادات.',
      CREDIT_EXCEEDS_INVOICE: 'الإشعارات الدائنة تتجاوز مبلغ الفاتورة؛ لعلها أُلغيت بالفعل.',
      INVOICE_NOT_NOTEABLE: 'لا يمكن إصدار إشعار لهذه الفاتورة.',
      generic: 'تعذّر الإرسال. حاول مجددًا.',
    } as Record<string, string>,
  },
  en: {
    title: 'E-invoicing (Phase 2)',
    send: 'Send to ZATCA',
    sending: 'Signing and sending…',
    retry: 'Retry sending',
    icv: 'Invoice counter',
    standard: 'Tax invoice (B2B)',
    simplified: 'Simplified tax invoice',
    sendHint: 'Once sent, the invoice cannot be edited or deleted; correct mistakes with a credit note.',
    resend: 'Correct and send again',
    resendHint: 'Correct the details, then send again. It goes as a new document with the same invoice number and does not count twice.',
    clearFirst: 'Do not give this invoice to the customer before ZATCA clears it.',
    late: 'It is more than 24 hours since this invoice was issued. It must still be reported, and we keep trying.',
    xml: 'Download XML',
    limit: (n: number) => `You have sent ${n} invoices to ZATCA this month, the free plan limit (${n} invoices a month). Upgrade to Pro to send without a limit. The count starts again each month.`,
    xmlMissing: 'We do not have ZATCA’s stamped copy of this invoice. Write to support@qaftr.com.',
    fixTotals: (total: string) => `Change the total to ${total}`,
    fixTotalsHint: 'An earlier version of Qaftr rounded VAT differently, so the total is a halala off ZATCA’s calculation. Update it, then send the invoice.',
    codes: 'ZATCA codes',
    creditNote: 'Issue credit or debit note',
    errors: {
      BUYER_NOT_READY: 'The customer’s B2B details are incomplete. Complete them on the Customers page.',
      SELLER_NOT_READY: 'The business profile is not complete for Phase 2.',
      INVOICE_TOTALS_MISMATCH: 'The total is a halala off ZATCA’s calculation. The total of a paid invoice is not changed, so this one cannot be sent.',
      LINE_TOTALS_MISMATCH: 'An item’s price was saved with 2 decimals, so quantity × price no longer gives the line total, and ZATCA does not accept that. Make a new invoice with prices of at most 2 decimals.',
      EGS_NOT_ONBOARDED: 'Connect your business to ZATCA first, from the business profile.',
      INVOICE_ALREADY_SIGNED: 'This invoice was already sent.',
      CHAIN_BUSY: 'Another invoice is being sent right now. Try again in a moment.',
      INVOICE_INVALID: 'Something on the invoice is not allowed by ZATCA. Check the item names, quantities and prices.',
      SIGNATURE_CHECK_FAILED: 'The invoice could not be signed with the device certificate. Renew it in Settings.',
      ZATCA_FREE_LIMIT: 'This invoice was not sent because the free plan’s monthly limit was reached.',
      CLEARED_XML_MISSING: 'We do not have ZATCA’s stamped copy of this invoice. Write to support@qaftr.com.',
      ISSUE_DATE_IN_FUTURE: 'The invoice is dated in the future. It is sent on that day.',
      CERT_EXPIRED: 'The device certificate has expired. Renew it in Settings.',
      RECONNECT_REQUIRED: 'ZATCA no longer accepts the device certificate. Renew it in Settings.',
      VAT_NUMBER_CHANGED: 'Your VAT number has changed. Connect again in Settings.',
      CREDIT_EXCEEDS_INVOICE: 'Credit notes would exceed the invoice amount; it may already be credited.',
      INVOICE_NOT_NOTEABLE: 'A note cannot be issued for this invoice.',
      generic: 'Could not send. Please try again.',
    } as Record<string, string>,
  },
}

const TONE: Record<keyof typeof STATUS_TONE, string> = {
  good: 'text-green-800',
  waiting: 'text-orange-800',
  bad: 'text-red-800',
  neutral: 'text-muted-foreground',
  info: 'text-blue-800',
}

const ICON = { good: CheckCircle2Icon, waiting: ClockIcon, bad: CircleAlertIcon, neutral: SendIcon, info: SendIcon }

function readError(e: unknown): { codes: string[]; messages: Array<{ code: string; message: string }> } {
  const { codes, messages } = (e && typeof e === 'object' ? e : {}) as { codes?: unknown; messages?: unknown }
  return {
    codes: Array.isArray(codes) ? codes.filter((c): c is string => typeof c === 'string') : [],
    messages: Array.isArray(messages) ? (messages as Array<{ code: string; message: string }>) : [],
  }
}

export function ZatcaInvoicePanel({
  lang,
  invoice,
  connected,
  env = null,
  onIssue,
  onRetry,
  onNote,
  onXml,
  originalLines = [],
  allowance = null,
  problem = null,
  awaitingClearance = false,
  sending = false,
  newTotal = null,
  totalsProblem = null,
  onFixTotals,
}: {
  lang: MarketingLang
  invoice: ZatcaInvoiceState
  /** The business has an active EGS for this deployment's ZATCA environment. */
  connected: boolean
  /** This deployment's ZATCA environment, for analytics. */
  env?: OnboardingEnv | null
  onIssue: () => Promise<unknown>
  onRetry: () => Promise<unknown>
  /** Only for invoices (not notes) that can be corrected. */
  onNote?: (input: NoteInput) => Promise<unknown>
  /** Downloads the signed (or cleared) XML. */
  onXml?: () => Promise<unknown>
  allowance?: ZatcaAllowance | null
  /** Why the connected device cannot sign (see unitProblem). */
  problem?: string | null
  /** The invoice may not go to the customer yet. */
  awaitingClearance?: boolean
  /** The page is sending a queued invoice by itself. */
  sending?: boolean
  /** Set when the saved total is not the one ZATCA works out: what it would become. */
  newTotal?: string | null
  /** Why the saved total cannot be sent, when it may not be corrected either. */
  totalsProblem?: 'INVOICE_TOTALS_MISMATCH' | 'LINE_TOTALS_MISMATCH' | null
  onFixTotals?: () => Promise<unknown>
  /** The invoice's lines, used to prefill a partial credit note. */
  originalLines?: NoteLine[]
}) {
  const t = TEXT[lang]
  const [running, setPending] = useState(false)
  const pending = running || sending
  const [error, setError] = useState<string | null>(null)
  const [crediting, setCrediting] = useState(false)
  const unsigned = isUnsent(invoice.zatcaStatus)
  const { codes, messages } = readError(invoice.zatcaLastError)
  const isInvoice = !invoice.zatcaKind || invoice.zatcaKind === 'invoice'
  const atLimit = connected && unsigned && isInvoice && allowance !== null && !allowanceLeft(allowance)
  useEffect(() => {
    if (atLimit && env) trackLimitReached(env)
  }, [atLimit, env])
  if (unsigned && !connected && !codes.length) return null
  // A note made in a test environment: the server never sends it for real.
  if (unsigned && !isInvoice && invoice.locked) return null

  const s = zatcaStatusCopy(invoice.zatcaStatus, invoice.zatcaTest)
  const Icon = ICON[s.tone]
  const refused = invoice.zatcaStatus === 'rejected'
  const waiting = invoice.zatcaStatus === 'signed' || invoice.zatcaStatus === 'pending_clearance'
  const fixTotals = connected && unsigned && newTotal && onFixTotals
  const stuck = connected && unsigned ? totalsProblem : null
  const action =
    fixTotals || stuck || !connected || atLimit || (problem && !waiting)
      ? null
      : unsigned
        ? { label: t.send, run: onIssue }
        : refused
          ? { label: t.resend, run: onIssue }
          : waiting
            ? { label: t.retry, run: onRetry }
            : null
  // Our own codes have their own text; ZATCA's say what to correct, or ZATCA's words.
  const reasons = [
    ...(problem && connected && !invoice.zatcaStatus.startsWith('reported') && !invoice.zatcaStatus.startsWith('cleared') ? [t.errors[problem]!] : []),
    ...(stuck ? [t.errors[stuck]!] : []),
    ...codes.filter((c) => t.errors[c] && c !== problem && !(atLimit && c === 'ZATCA_FREE_LIMIT') && !(newTotal && c === 'INVOICE_TOTALS_MISMATCH')).map((c) => t.errors[c]!),
    ...(refused ? (messages.length ? messages : codes.map((code) => ({ code, message: '' }))).map((m) => refusalText(m, lang)) : []),
  ]
  const zatcaCodes = codes.filter((c) => !t.errors[c])
  const late = waiting && invoice.reportDueAt && new Date(invoice.reportDueAt) < new Date()
  const creditable =
    connected &&
    !problem &&
    onNote &&
    ['signed', 'pending_clearance', 'reported', 'reported_with_warnings', 'cleared', 'cleared_with_warnings'].includes(invoice.zatcaStatus)

  async function run(action: () => Promise<unknown>) {
    setPending(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      const message = e instanceof Error ? e.message : ''
      setError(t.errors[message] ?? t.errors.generic!)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="border-t border-border pt-4" data-testid="zatca-invoice-panel">
      <h2 className="text-sm font-semibold text-foreground">{t.title}</h2>
      <p className={cn('mt-2 inline-flex items-center gap-1.5 text-sm font-medium', TONE[s.tone])}>
        <Icon className="size-4" aria-hidden />
        {s[lang]}
      </p>
      {invoice.icv ? (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
          {invoice.zatcaSubtype ? (
            <>
              <dt className="text-muted-foreground">{lang === 'ar' ? 'النوع' : 'Type'}</dt>
              <dd>{invoice.zatcaSubtype === 'standard' ? t.standard : t.simplified}</dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">{t.icv}</dt>
          <dd dir="ltr" className="text-start font-mono">
            {invoice.icv}
          </dd>
        </dl>
      ) : null}
      {reasons.length ? (
        <ul className="mt-2 space-y-1 text-sm text-destructive">
          {[...new Set(reasons)].map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ) : null}
      {zatcaCodes.length ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {t.codes}: <span dir="ltr">{zatcaCodes.join(', ')}</span>
        </p>
      ) : null}
      {late ? <p className="mt-2 text-sm text-orange-800">{t.late}</p> : null}
      {invoice.clearedXmlMissing ? <p className="mt-2 text-sm text-destructive">{t.xmlMissing}</p> : null}
      {awaitingClearance ? <p className="mt-2 text-sm text-foreground">{t.clearFirst}</p> : null}
      {atLimit ? (
        <div className="mt-3 flex flex-wrap items-center gap-3" data-testid="zatca-limit">
          <p className="text-sm text-foreground">{t.limit(allowance.limit ?? 0)}</p>
          <Button asChild size="sm" className="qaftr-btn-primary">
            <a href={`/workspace/billing${lang === 'en' ? '?lang=en' : ''}`}>{getBillingCopy(lang).upgradeLink}</a>
          </Button>
        </div>
      ) : null}
      {fixTotals ? (
        <div className="mt-3">
          <p className="text-sm text-foreground">{t.fixTotalsHint}</p>
          <Button type="button" size="sm" className="mt-2" disabled={pending} onClick={() => void run(onFixTotals)}>
            {t.fixTotals(newTotal)}
          </Button>
        </div>
      ) : null}
      {action && unsigned ? <p className="mt-2 text-xs text-muted-foreground">{t.sendHint}</p> : null}
      {action && refused ? <p className="mt-2 text-xs text-muted-foreground">{t.resendHint}</p> : null}
      {action ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button type="button" size="sm" className="gap-1.5" disabled={pending} onClick={() => void run(action.run)}>
            <SendIcon className="size-3.5" aria-hidden />
            {pending ? t.sending : action.label}
          </Button>
        </div>
      ) : null}
      {error && !crediting ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {onXml && !unsigned && !refused && !awaitingClearance && !invoice.clearedXmlMissing ? (
        <Button type="button" size="sm" variant="outline" className="me-2 mt-3 gap-1.5 align-top" disabled={pending} onClick={() => void run(onXml)}>
          <DownloadIcon className="size-3.5" aria-hidden />
          {t.xml}
        </Button>
      ) : null}
      {creditable && !crediting ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-3 align-top"
          onClick={() => {
            setError(null)
            setCrediting(true)
          }}
        >
          {t.creditNote}
        </Button>
      ) : null}
      {creditable && crediting ? (
        <ZatcaNoteForm
          lang={lang}
          originalLines={originalLines}
          pending={pending}
          error={error}
          onSubmit={(input) => void run(() => onNote(input))}
          onCancel={() => {
            setCrediting(false)
            setError(null)
          }}
        />
      ) : null}
    </section>
  )
}
