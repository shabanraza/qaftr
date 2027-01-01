import { useState } from 'react'
import { CheckCircle2Icon, FlaskConicalIcon, PlugZapIcon } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { FormSection } from './FormSection'
import { Field, FieldError, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import type { MarketingLang } from '#/lib/marketing/lang'
import { Checkbox } from '#/components/ui/checkbox'
import { getBillingCopy } from '#/lib/billing/copy'
import type { ZatcaAllowance } from '#/lib/zatca/allowance'
import { digitChars } from '#/lib/workspace/number-input'
import { formatQty } from '#/lib/workspace/document-display'
import { STATUS_TONE } from '#/lib/workspace/status-tone'
import { cn } from '#/lib/utils'
import { INLINE_FIELD } from './PartyFields'

export interface ZatcaOnboardingStatus {
  env: 'sandbox' | 'simulation' | 'production' | null
  gate: 'ZATCA_DISABLED' | 'ZATCA_NOT_OPEN' | null
  hasBusiness: boolean
  sellerReady: boolean
  sandboxOtp: string | null
  allowance: ZatcaAllowance
  /** Why the connected device cannot sign (see unitProblem); null = ready. */
  problem: string | null
  unit: {
    id: string
    status: string
    commonName: string
    egsSerial: string
    certNotAfter: Date | null
    createdAt: Date
    autoSend: boolean
  } | null
}

export interface OnboardValues {
  industry: string
  branchName?: string
  otp?: string
}

const TEXT = {
  ar: {
    title: 'الربط مع هيئة الزكاة (المرحلة الثانية)',
    hint: 'نُسجّل جهاز فوترة (EGS) باسم منشأتك لدى هيئة الزكاة والضريبة والجمارك، ثم توقَّع فواتيرك وتُرسَل تلقائيًا.',
    sandbox: 'بيئة الاختبار لدى هيئة الزكاة: لا تُرسَل فواتير حقيقية، ونستخدم رمز التحقق التجريبي.',
    simulation: 'بيئة المحاكاة لدى هيئة الزكاة: استخدم رمز تحقق من بوابة فاتورة للمحاكاة.',
    notReady: 'أكمل ملف المنشأة أعلاه (الرقم الضريبي، السجل التجاري والعنوان الوطني) قبل الربط.',
    noBusiness: 'احفظ ملف المنشأة أولًا.',
    industry: 'النشاط التجاري',
    industryPh: 'تجارة التجزئة',
    branchPh: 'المركز الرئيسي',
    branch: 'اسم الفرع (اختياري)',
    otp: 'رمز التحقق (OTP) من بوابة فاتورة',
    steps: {
      title: 'كيف تحصل على رمز التحقق',
      production: 'ادخل إلى fatoora.zatca.gov.sa بحساب منشأتك لدى هيئة الزكاة.',
      simulation: 'ادخل إلى fatoora.zatca.gov.sa بحساب منشأتك لدى هيئة الزكاة، ثم افتح بوابة فاتورة للمحاكاة (FATOORA Simulation Portal).',
      onboard: 'اختر تسجيل وحدة أو جهاز جديد (Onboard new solution unit/device) وأنشئ رمزًا لجهاز واحد.',
      renew: 'اختر تجديد معرّف ختم التشفير الحالي (Renewing Existing CSID) وأنشئ رمزًا لجهاز واحد.',
      enter: 'اكتب الرمز هنا خلال ساعة من إنشائه.',
    },
    renew: 'تجديد الشهادة',
    renewing: 'جارٍ التجديد… قد يستغرق دقيقة',
    renewed: 'جُدّدت الشهادة.',
    autoSend: 'أرسل الفواتير الجديدة إلى الهيئة فور حفظها',
    allowance: (used: number, limit: number) => `أرسلت ${formatQty(used, 'ar')} من ${formatQty(limit, 'ar')} فواتير إلى الهيئة هذا الشهر في الخطة المجانية. الإرسال في برو بلا حد.`,
    problems: {
      CERT_EXPIRED: 'انتهت شهادة الجهاز. لا يمكن إرسال الفواتير حتى تجديدها.',
      RECONNECT_REQUIRED: 'لم تعد الهيئة تقبل شهادة الجهاز. جدّدها لمتابعة الإرسال.',
      VAT_NUMBER_CHANGED: 'تغيّر الرقم الضريبي لمنشأتك. اربط من جديد بالرقم الحالي لمتابعة الإرسال.',
    } as Record<string, string>,
    otpInvalid: 'رمز التحقق 6 أرقام.',
    industryRequired: 'اكتب النشاط التجاري.',
    submit: 'الربط مع هيئة الزكاة',
    pending: 'جارٍ الربط… قد يستغرق دقيقة',
    connected: 'متصل بهيئة الزكاة',
    device: 'اسم الجهاز',
    validUntil: 'الشهادة صالحة حتى',
    expiring: (d: number) => `تنتهي شهادة الجهاز خلال ${formatQty(d, 'ar')} يومًا. جدّدها برمز تحقق جديد من بوابة فاتورة قبل انتهائها حتى لا يتوقف الإرسال.`,
    errors: {
      SELLER_NOT_READY: 'ملف المنشأة غير مكتمل للمرحلة الثانية.',
      OTP_INVALID: 'رمز التحقق 6 أرقام.',
      OTP_REJECTED: 'رمز التحقق غير صحيح أو منتهي. أنشئ رمزًا جديدًا من بوابة فاتورة.',
      CSR_REJECTED: 'رفضت الهيئة طلب الشهادة. راجع بيانات المنشأة ثم حاول مجددًا.',
      COMPLIANCE_CHECK_FAILED: 'لم تجتز فواتير الاختبار فحص الهيئة. راجع بيانات المنشأة ثم حاول مجددًا.',
      PRODUCTION_CSID_FAILED: 'تعذّر إصدار شهادة الإنتاج. حاول مجددًا بعد قليل.',
      ZATCA_UNAVAILABLE: 'خدمة هيئة الزكاة غير متاحة الآن. حاول بعد قليل.',
      ZATCA_NOT_OPEN: 'نفتح الربط مع هيئة الزكاة على مراحل، ولم يُفتح لمنشأتك بعد. راسلنا على support@qaftr.com لإضافتها.',
      EGS_ALREADY_ACTIVE: 'منشأتك مربوطة بالفعل.',
      RENEWAL_NOT_POSSIBLE: 'تغيّر الرقم الضريبي لمنشأتك. اربط من جديد بدل التجديد.',
      generic: 'تعذّر الربط. حاول مجددًا.',
    } as Record<string, string>,
  },
  en: {
    title: 'Connect to ZATCA (Phase 2)',
    hint: 'We register an e-invoicing device (EGS) for your business with ZATCA, then your invoices are signed and sent automatically.',
    sandbox: 'ZATCA test environment: no real invoices are sent, and the test OTP is used for you.',
    simulation: 'ZATCA simulation environment: use an OTP from the Fatoora simulation portal.',
    notReady: 'Complete the business profile above (VAT number, CR number and national address) before connecting.',
    noBusiness: 'Save the business profile first.',
    industry: 'Business activity',
    industryPh: 'Retail trading',
    branchPh: 'Head Office',
    branch: 'Branch name (optional)',
    otp: 'One-time password (OTP) from the Fatoora portal',
    steps: {
      title: 'How to get the OTP',
      production: 'Sign in at fatoora.zatca.gov.sa with your business’s ZATCA account.',
      simulation: 'Sign in at fatoora.zatca.gov.sa with your business’s ZATCA account, then open the FATOORA Simulation Portal.',
      onboard: 'Choose “Onboard new solution unit/device” and generate a code for one device.',
      renew: 'Choose “Renewing Existing Cryptographic Stamp Identifier (CSID)” and generate a code for one device.',
      enter: 'Enter the code here within one hour.',
    },
    renew: 'Renew certificate',
    renewing: 'Renewing… this can take a minute',
    renewed: 'Certificate renewed.',
    autoSend: 'Send new invoices to ZATCA as soon as they are saved',
    allowance: (used: number, limit: number) => `You have sent ${used} of ${limit} invoices to ZATCA this month on the free plan. Sending is unlimited on Pro.`,
    problems: {
      CERT_EXPIRED: 'The device certificate has expired. Invoices cannot be sent until it is renewed.',
      RECONNECT_REQUIRED: 'ZATCA no longer accepts the device certificate. Renew it to keep sending.',
      VAT_NUMBER_CHANGED: 'Your VAT number has changed. Connect again with the current number to keep sending.',
    } as Record<string, string>,
    otpInvalid: 'The OTP is 6 digits.',
    industryRequired: 'Enter your business activity.',
    submit: 'Connect to ZATCA',
    pending: 'Connecting… this can take a minute',
    connected: 'Connected to ZATCA',
    device: 'Device name',
    validUntil: 'Certificate valid until',
    expiring: (d: number) => `The device certificate expires in ${d} days. Renew it with a new Fatoora OTP before then so sending does not stop.`,
    errors: {
      SELLER_NOT_READY: 'The business profile is not complete for Phase 2.',
      OTP_INVALID: 'The OTP is 6 digits.',
      OTP_REJECTED: 'The OTP is wrong or expired. Generate a new one in the Fatoora portal.',
      CSR_REJECTED: 'ZATCA rejected the certificate request. Check the business details and try again.',
      COMPLIANCE_CHECK_FAILED: 'The test invoices did not pass ZATCA’s checks. Check the business details and try again.',
      PRODUCTION_CSID_FAILED: 'ZATCA could not issue the production certificate. Try again shortly.',
      ZATCA_UNAVAILABLE: 'ZATCA is not reachable right now. Try again shortly.',
      ZATCA_NOT_OPEN: 'We are opening the ZATCA connection in stages, and it is not open for your business yet. Write to support@qaftr.com to be added.',
      EGS_ALREADY_ACTIVE: 'Your business is already connected.',
      RENEWAL_NOT_POSSIBLE: 'Your VAT number has changed. Connect again instead of renewing.',
      generic: 'Could not connect. Please try again.',
    } as Record<string, string>,
  },
}

const toLatinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\s/g, '')

function OtpSteps({ lang, env, renewal = false }: { lang: MarketingLang; env: ZatcaOnboardingStatus['env']; renewal?: boolean }) {
  const { steps } = TEXT[lang]
  return (
    <div className="text-sm">
      <p className="font-medium text-foreground">{steps.title}</p>
      <ol className="mt-1 list-decimal space-y-1 ps-5 text-muted-foreground">
        <li>{env === 'simulation' ? steps.simulation : steps.production}</li>
        <li>{renewal ? steps.renew : steps.onboard}</li>
        <li>{steps.enter}</li>
      </ol>
    </div>
  )
}

function OtpField({ lang, id, value, error, onChange }: { lang: MarketingLang; id: string; value: string; error?: string; onChange: (v: string) => void }) {
  return (
    <Field className={INLINE_FIELD} data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{TEXT[lang].otp}</FieldLabel>
      <Input
        id={id}
        dir="ltr"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={value}
        maxLength={12}
        aria-invalid={Boolean(error)}
        onChange={(e) => onChange(digitChars(e.target.value))}
      />
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  )
}

const RENEW_WITHIN_DAYS = 30

function ConnectedDevice({
  lang,
  status,
  unit,
  onRenew,
  onAutoSend,
}: {
  lang: MarketingLang
  status: ZatcaOnboardingStatus
  unit: NonNullable<ZatcaOnboardingStatus['unit']>
  onRenew: (v: { otp?: string }) => Promise<unknown>
  onAutoSend: (on: boolean) => Promise<unknown>
}) {
  const t = TEXT[lang]
  const [open, setOpen] = useState(false)
  const [otp, setOtp] = useState('')
  const [otpError, setOtpError] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [renewed, setRenewed] = useState(false)
  const needsOtp = !status.sandboxOtp
  const days = unit.certNotAfter ? Math.ceil((new Date(unit.certNotAfter).getTime() - Date.now()) / 86_400_000) : null
  const expiring = days !== null && days <= RENEW_WITHIN_DAYS
  const warning = status.problem ? t.problems[status.problem] : expiring ? t.expiring(days) : null
  const { limit, used } = status.allowance

  async function renew(e: React.FormEvent) {
    e.preventDefault()
    const code = toLatinDigits(otp)
    const invalid = needsOtp && !/^\d{6}$/.test(code)
    setOtpError(invalid ? t.otpInvalid : undefined)
    setError(null)
    if (invalid) return
    setPending(true)
    try {
      await onRenew(needsOtp ? { otp: code } : {})
      setOpen(false)
      setOtp('')
      setRenewed(true)
    } catch (err) {
      setError(t.errors[err instanceof Error ? err.message : ''] ?? t.errors.generic!)
    } finally {
      setPending(false)
    }
  }

  async function toggleAutoSend(on: boolean) {
    setError(null)
    await onAutoSend(on).catch(() => setError(t.errors.generic!))
  }

  return (
    <div className="space-y-4">
      {!status.problem ? (
        <p className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-sm font-medium', STATUS_TONE.good)}>
          <CheckCircle2Icon className="size-4" aria-hidden />
          {t.connected}
        </p>
      ) : null}
      {warning ? (
        <p role="alert" className={cn('rounded-lg border px-3 py-2 text-sm', STATUS_TONE[status.problem ? 'bad' : 'waiting'])}>
          {warning}
        </p>
      ) : null}
      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="text-muted-foreground">{t.device}</dt>
        <dd dir="ltr" className="text-start font-mono text-xs leading-5">
          {unit.commonName}
        </dd>
        {unit.certNotAfter ? (
          <>
            <dt className="text-muted-foreground">{t.validUntil}</dt>
            <dd>{formatDate(unit.certNotAfter, lang)}</dd>
          </>
        ) : null}
      </dl>
      <label className="flex items-center gap-2 text-sm text-foreground">
        <Checkbox checked={unit.autoSend} onCheckedChange={(v) => void toggleAutoSend(v === true)} />
        {t.autoSend}
      </label>
      {limit !== null ? (
        <p className="text-sm text-muted-foreground" data-testid="zatca-allowance">
          {t.allowance(Math.min(used, limit), limit)}{' '}
          <a href={`/workspace/billing${lang === 'en' ? '?lang=en' : ''}`} className="font-medium text-primary underline underline-offset-2">
            {getBillingCopy(lang).upgradeLink}
          </a>
        </p>
      ) : null}
      {status.problem === 'VAT_NUMBER_CHANGED' ? null : open ? (
        <form className="space-y-4" onSubmit={renew} noValidate>
          {needsOtp ? (
            <>
              <OtpSteps lang={lang} env={status.env} renewal />
              <div className="sm:max-w-sm">
                <OtpField lang={lang} id="zatca-renew-otp" value={otp} error={otpError} onChange={setOtp} />
              </div>
            </>
          ) : null}
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? t.renewing : t.renew}
          </Button>
        </form>
      ) : (
        <Button type="button" size="sm" variant={warning ? 'default' : 'outline'} onClick={() => setOpen(true)}>
          {t.renew}
        </Button>
      )}
      {renewed && !open ? (
        <p role="status" className="text-sm text-green-800">
          {t.renewed}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

const formatDate = (d: Date, lang: MarketingLang) =>
  new Date(d).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { year: 'numeric', month: 'long', day: 'numeric' })

export function ZatcaOnboardingCard({
  lang,
  status,
  onOnboard,
  onRenew,
  onAutoSend,
}: {
  lang: MarketingLang
  status: ZatcaOnboardingStatus
  onOnboard: (values: OnboardValues) => Promise<unknown>
  onRenew: (values: { otp?: string }) => Promise<unknown>
  onAutoSend: (on: boolean) => Promise<unknown>
}) {
  const t = TEXT[lang]
  const [industry, setIndustry] = useState('')
  const [branchName, setBranchName] = useState('')
  const [otp, setOtp] = useState('')
  const [fieldErrors, setFieldErrors] = useState<{ industry?: string; otp?: string }>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (!status.env || status.gate === 'ZATCA_DISABLED') return null
  const needsOtp = !status.sandboxOtp
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const errs: typeof fieldErrors = {}
    if (!industry.trim()) errs.industry = t.industryRequired
    const code = toLatinDigits(otp)
    if (needsOtp && !/^\d{6}$/.test(code)) errs.otp = t.otpInvalid
    setFieldErrors(errs)
    setServerError(null)
    if (Object.keys(errs).length) return
    const values: OnboardValues = { industry: industry.trim() }
    if (branchName.trim()) values.branchName = branchName.trim()
    if (needsOtp) values.otp = code
    setPending(true)
    try {
      await onOnboard(values)
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      setServerError(t.errors[message] ?? t.errors.generic!)
    } finally {
      setPending(false)
    }
  }

  const title = (
    <>
      <PlugZapIcon className="size-4 text-primary" aria-hidden />
      {t.title}
    </>
  )
  if (status.gate === 'ZATCA_NOT_OPEN') return <FormSection data-testid="zatca-onboarding" title={title} description={t.errors.ZATCA_NOT_OPEN}>{null}</FormSection>

  return (
    <FormSection data-testid="zatca-onboarding" title={title} description={t.hint}>
        {status.env !== 'production' ? (
          <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            <FlaskConicalIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {status.env === 'sandbox' ? t.sandbox : t.simulation}
          </p>
        ) : null}

        {status.unit ? <ConnectedDevice lang={lang} status={status} unit={status.unit} onRenew={onRenew} onAutoSend={onAutoSend} /> : null}
        {status.unit && status.problem !== 'VAT_NUMBER_CHANGED' ? null : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            {!status.hasBusiness || !status.sellerReady ? (
              <p className="text-sm text-muted-foreground">{status.hasBusiness ? t.notReady : t.noBusiness}</p>
            ) : null}
            {needsOtp ? <OtpSteps lang={lang} env={status.env} /> : null}
            <div className="grid gap-4 sm:gap-3">
              <Field className={INLINE_FIELD} data-invalid={Boolean(fieldErrors.industry)}>
                <FieldLabel htmlFor="zatca-industry">{t.industry}</FieldLabel>
                <Input
                  id="zatca-industry"
                  value={industry}
                  placeholder={t.industryPh}
                  maxLength={100}
                  aria-invalid={Boolean(fieldErrors.industry)}
                  onChange={(e) => setIndustry(e.target.value)}
                />
                {fieldErrors.industry ? <FieldError>{fieldErrors.industry}</FieldError> : null}
              </Field>
              <Field className={INLINE_FIELD}>
                <FieldLabel htmlFor="zatca-branch">{t.branch}</FieldLabel>
                <Input id="zatca-branch" placeholder={t.branchPh} value={branchName} maxLength={100} onChange={(e) => setBranchName(e.target.value)} />
              </Field>
              {needsOtp ? <OtpField lang={lang} id="zatca-otp" value={otp} error={fieldErrors.otp} onChange={setOtp} /> : null}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={pending || !status.hasBusiness || !status.sellerReady}>
                {pending ? t.pending : t.submit}
              </Button>
              {serverError ? (
                <p role="alert" className="text-sm text-destructive">
                  {serverError}
                </p>
              ) : null}
            </div>
          </form>
        )}
    </FormSection>
  )
}
