import { useMemo, useState } from 'react'
import { CheckCircle2Icon, CircleAlertIcon } from 'lucide-react'
import { checkSellerFormat, normalizePartyInput, sellerZatcaReadiness } from '@zatca/shared'
import type { PartyIssue } from '@zatca/shared'
import { Button } from '#/components/ui/button'
import { Field, FieldError, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { FormSection } from './FormSection'
import type { MarketingLang } from '#/lib/marketing/lang'
import { formatQty } from '#/lib/workspace/document-display'
import { formatIban, isSaudiIban, normalizeIban } from '#/lib/workspace/iban'
import { STATUS_TONE } from '#/lib/workspace/status-tone'
import { getPartyCopy } from '#/lib/zatca/party-copy'
import { parseProfileError } from '#/lib/zatca/party-input'
import { cn } from '#/lib/utils'
import { INLINE_FIELD, PartyFields } from './PartyFields'
import type { PartyFormKey, PartyValues } from './PartyFields'

const IDENTITY: PartyFormKey[] = ['nameAr', 'nameEn', 'vatNumber', 'crNumber']
const ADDRESS: PartyFormKey[] = ['street', 'buildingNumber', 'additionalNumber', 'district', 'city', 'postalCode']
const ALL = [...IDENTITY, ...ADDRESS]

export type BusinessProfileValues = Record<(typeof ALL)[number] | 'bankName' | 'iban', string | null>

const TEXT = {
  ar: {
    identityTitle: 'بيانات المنشأة',
    bankTitle: 'الحساب البنكي على الفواتير',
    bankName: 'اسم البنك',
    iban: 'رقم الآيبان',
    badIban: 'رقم الآيبان غير صحيح. يبدأ بـ SA ويليه ٢٢ رقماً.',
    save: 'حفظ',
    saving: 'جارٍ الحفظ…',
    saved: 'تم الحفظ',
    failed: 'تعذّر الحفظ. حاول مرة أخرى.',
    ready: 'ملفك مكتمل للمرحلة الثانية من الفوترة الإلكترونية (الربط مع هيئة الزكاة والضريبة والجمارك).',
    missing: (n: number) => `البيانات الناقصة للمرحلة الثانية: ${formatQty(n, 'ar')}`,
  },
  en: {
    identityTitle: 'Business details',
    bankTitle: 'Bank account on invoices',
    bankName: 'Bank name',
    iban: 'IBAN',
    badIban: 'This IBAN is not correct. It is SA followed by 22 digits.',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Saved',
    failed: 'Could not save. Please try again.',
    ready: 'Your profile is complete for ZATCA Phase 2 (integration).',
    missing: (n: number) => `${formatQty(n, 'en')} ${n === 1 ? 'detail' : 'details'} missing for ZATCA Phase 2`,
  },
}

const toForm = (initial: Partial<BusinessProfileValues> | null): PartyValues =>
  Object.fromEntries(ALL.map((k) => [k, initial?.[k] ?? ''])) as PartyValues

export function BusinessProfileForm({
  lang,
  initial,
  onSave,
}: {
  lang: MarketingLang
  initial: Partial<BusinessProfileValues> | null
  onSave: (values: BusinessProfileValues) => Promise<unknown> | unknown
}) {
  const copy = getPartyCopy(lang)
  const t = TEXT[lang]
  const [values, setValues] = useState<PartyValues>(() => toForm(initial))
  const [bank, setBank] = useState({ bankName: initial?.bankName ?? '', iban: initial?.iban ? formatIban(initial.iban) : '' })
  const badIban = Boolean(bank.iban.trim()) && !isSaudiIban(bank.iban)
  const [showErrors, setShowErrors] = useState(false)
  const [serverIssues, setServerIssues] = useState<PartyIssue[]>([])
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')

  const formatIssues = useMemo(() => {
    const issues = checkSellerFormat({ ...values, name: values.nameAr })
    if (!values.nameAr?.trim()) issues.unshift({ field: 'name', code: 'REQUIRED' })
    return issues
  }, [values])
  const readiness = useMemo(() => sellerZatcaReadiness({ ...values, name: values.nameAr }), [values])
  const shownIssues = showErrors ? [...formatIssues, ...serverIssues.filter((s) => !formatIssues.some((f) => f.field === s.field))] : serverIssues

  const onChange = (key: PartyFormKey, value: string) => {
    setValues((v) => ({ ...v, [key]: value }))
    setServerIssues((issues) => issues.filter((i) => i.field !== key))
    if (state !== 'saving') setState('idle')
  }

  const onBankChange = (key: 'bankName' | 'iban', value: string) => {
    setBank((b) => ({ ...b, [key]: value }))
    if (state !== 'saving') setState('idle')
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setShowErrors(true)
    if (formatIssues.length || badIban) return
    setState('saving')
    try {
      const normalized = normalizePartyInput(values)
      const payload = {
        ...Object.fromEntries(ALL.map((k) => [k, normalized[k] ?? null])),
        bankName: bank.bankName.trim() || null,
        iban: normalizeIban(bank.iban) || null,
      } as BusinessProfileValues
      await onSave(payload)
      setServerIssues([])
      setState('saved')
    } catch (error) {
      const issues = parseProfileError(error instanceof Error ? error.message : undefined)
      setServerIssues(issues)
      setState(issues.length ? 'idle' : 'failed')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col">
          <FormSection label={t.identityTitle}>
            <PartyFields inline idPrefix="biz" keys={IDENTITY} values={values} onChange={onChange} issues={shownIssues} copy={copy} />
          </FormSection>
          <FormSection label={copy.addressTitle}>
            <PartyFields inline idPrefix="biz" keys={ADDRESS} values={values} onChange={onChange} issues={shownIssues} copy={copy} />
          </FormSection>
          <FormSection label={t.bankTitle}>
            <div className="grid gap-4 sm:gap-3">
              <Field className={INLINE_FIELD}>
                <FieldLabel htmlFor="biz-bankName">{t.bankName}</FieldLabel>
                <Input id="biz-bankName" value={bank.bankName} maxLength={100} dir="auto" onChange={(e) => onBankChange('bankName', e.target.value)} />
              </Field>
              <Field className={INLINE_FIELD} data-invalid={(showErrors && badIban) || undefined}>
                <FieldLabel htmlFor="biz-iban">{t.iban}</FieldLabel>
                <Input
                  id="biz-iban"
                  value={bank.iban}
                  maxLength={34}
                  dir="ltr"
                  placeholder="SA00 0000 0000 0000 0000 0000"
                  aria-invalid={(showErrors && badIban) || undefined}
                  onChange={(e) => onBankChange('iban', e.target.value)}
                />
                {showErrors && badIban ? <FieldError>{t.badIban}</FieldError> : null}
              </Field>
            </div>
          </FormSection>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" className="qaftr-btn-primary" disabled={state === 'saving'}>
            {state === 'saving' ? t.saving : t.save}
          </Button>
          {state === 'saved' ? (
            <p role="status" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary">
              <CheckCircle2Icon className="size-4" aria-hidden />
              {t.saved}
            </p>
          ) : null}
          {state === 'failed' ? (
            <p role="alert" className="text-sm text-destructive">
              {t.failed}
            </p>
          ) : null}
        </div>
      </div>

      <aside
        data-testid="zatca-readiness"
        aria-live="polite"
        className={cn('order-first rounded-lg border px-4 py-3 text-sm', STATUS_TONE[readiness.ready ? 'good' : 'waiting'])}
      >
        {readiness.ready ? (
          <p className="flex gap-2 font-medium">
            <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t.ready}
          </p>
        ) : (
          <>
            <p className="flex gap-2 font-semibold">
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t.missing(readiness.issues.length)}
            </p>
            <ul className="mt-2 flex list-disc flex-col gap-1 ps-9">
              {readiness.issues.map((issue) => (
                <li key={issue.field}>{copy.issueLine(issue.field === 'name' ? { ...issue, field: 'nameAr' as never } : issue)}</li>
              ))}
            </ul>
          </>
        )}
      </aside>
    </form>
  )
}
