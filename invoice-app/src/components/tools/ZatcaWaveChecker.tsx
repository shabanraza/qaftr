import { useEffect, useId, useRef, useState } from 'react'
import { track } from '#/lib/analytics/track'
import { Link } from '@tanstack/react-router'
import {
  CalendarClockIcon,
  CalendarPlusIcon,
  DownloadIcon,
} from 'lucide-react'
import { ZATCA_REVENUE_YEARS, getZatcaWaveStatus } from '@zatca/shared'
import type { ZatcaRevenueYear, ZatcaWaveStatus } from '@zatca/shared'
import { langDir } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'
import { SUPPORT_EMAIL } from '#/lib/marketing/constants'
import { parseAmountInput } from '#/lib/ae/format'
import { formatSaDate, formatSaNumber, toArabicIndic, todayInSaudi } from '#/lib/sa/format'
import { getWaveCopy } from '#/lib/sa/wave-copy'
import { buildWaveReminder } from '#/lib/sa/wave-reminder'
import { downloadBlob } from '#/lib/invoice/pdf-render'
import { AuthGateDialog } from '#/components/instant-invoice/AuthGateDialog'
import { useSignedIn } from '#/lib/session-state'
import { WhatsAppIcon } from '#/components/ui/whatsapp-icon'
import { Button } from '#/components/ui/button'
import { FieldError } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { RadioGroup as RadioGroupRoot, RadioGroupItem } from '#/components/ui/radio-group'
import { FieldRow, ResultEmpty, ToolColumns, ToolMore, ToolPanel, choiceClass, toolLink } from '#/components/tools/ToolKit'
import { cn } from '#/lib/utils'

type Answer = 'yes' | 'no' | 'unsure'

type ZatcaWaveCheckerProps = {
  lang: MarketingLang
  /** Fixed "today" (YYYY-MM-DD) for tests; defaults to the Saudi calendar day at submit time. */
  today?: string
}

function fill(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '')
}

function RadioGroup({
  name,
  legend,
  options,
  value,
  onChange,
  error,
  dir,
}: {
  name: string
  legend: string
  options: ReadonlyArray<readonly [Answer, string]>
  value: Answer | null
  onChange: (value: Answer) => void
  error?: string
  dir: 'ltr' | 'rtl'
}) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p id={`${id}-legend`} className="text-[0.8125rem] font-medium text-foreground">
        {legend}
      </p>
      <RadioGroupRoot
        name={name}
        aria-labelledby={`${id}-legend`}
        aria-describedby={error ? `${id}-error` : undefined}
        dir={dir}
        value={value ?? ''}
        onValueChange={(next) => onChange(next as Answer)}
        className="grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-1.5"
      >
        {options.map(([optionValue, label]) => (
          <Label
            key={optionValue}
            htmlFor={`${id}-${optionValue}`}
            className={choiceClass}
          >
            <RadioGroupItem id={`${id}-${optionValue}`} value={optionValue} className="sr-only" />
            {label}
          </Label>
        ))}
      </RadioGroupRoot>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  )
}

export function ZatcaWaveChecker({ lang, today }: ZatcaWaveCheckerProps) {
  const copy = getWaveCopy(lang)
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  const digits = (s: string) => (lang === 'ar' ? toArabicIndic(s) : s)
  const [vat, setVat] = useState<Answer | null>(null)
  const [notified, setNotified] = useState<Answer | null>(null)
  const [revenues, setRevenues] = useState<Record<ZatcaRevenueYear, string>>({
    2022: '',
    2023: '',
    2024: '',
    2025: '',
  })
  const [errors, setErrors] = useState<{ vat?: boolean; revenue?: boolean; years: ZatcaRevenueYear[] }>({
    years: [],
  })
  const [result, setResult] = useState<ZatcaWaveStatus | null>(null)
  const resultRef = useRef<HTMLElement>(null)
  const [scrollToken, setScrollToken] = useState(0)
  const [signupOpen, setSignupOpen] = useState(false)
  const signedIn = useSignedIn()

  useEffect(() => {
    if (!scrollToken || !resultRef.current) return
    const small =
      typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 1023px)').matches
    if (!small) return
    const el = resultRef.current
    requestAnimationFrame(() => {
      if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      el.focus({ preventScroll: true })
    })
  }, [scrollToken])

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const registered = vat === 'yes'
    const parsed: Partial<Record<ZatcaRevenueYear, number>> = {}
    const badYears: ZatcaRevenueYear[] = []
    for (const year of ZATCA_REVENUE_YEARS) {
      const raw = revenues[year].trim()
      if (!raw) continue
      const n = parseAmountInput(raw)
      if (Number.isNaN(n) || n < 0) badYears.push(year)
      else parsed[year] = n
    }
    const nextErrors = {
      vat: vat === null,
      revenue: registered && Object.keys(parsed).length === 0 && badYears.length === 0,
      years: registered ? badYears : [],
    }
    setErrors(nextErrors)
    if (nextErrors.vat || nextErrors.revenue || nextErrors.years.length) {
      setResult(null)
      return
    }
    const status = getZatcaWaveStatus({
      // "not sure" is treated like registered only if revenue was entered
      vatRegistered: registered || (vat === 'unsure' && Object.keys(parsed).length > 0),
      revenues: parsed,
      notified: notified === null || notified === 'unsure' ? null : notified === 'yes',
      today: today ?? todayInSaudi(),
    })
    setResult(status)
    track('tool_used', { tool: 'zatca_wave_checker', result: status.status })
    setScrollToken((t) => t + 1)
  }

  // Deadline reminder: only for a future deadline from the wave data.
  const reminderInput =
    result?.status === 'due' && result.wave && result.deadline && result.daysRemaining
      ? { lang, wave: result.wave, deadline: result.deadline, daysRemaining: result.daysRemaining }
      : null
  const reminder = reminderInput ? buildWaveReminder({ ...reminderInput, now: new Date() }) : null
  const trackReminder = (cta: 'wave_reminder_ics' | 'wave_reminder_google' | 'wave_reminder_whatsapp') =>
    track('cta_click', { cta, cta_location: 'wave_checker_result' })

  function downloadIcs() {
    if (!reminderInput) return
    trackReminder('wave_reminder_ics')
    // rebuilt on click so DTSTAMP is the download time
    const { ics, filename } = buildWaveReminder({ ...reminderInput, now: new Date() })
    downloadBlob(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), filename)
  }

  const subject = encodeURIComponent(copy.notifySubject)
  const mailto = `mailto:${SUPPORT_EMAIL}?subject=${subject}`

  return (
    <section className="qaftr-wrap pb-6">
      <ToolColumns>
        <ToolPanel title={copy.formTitle} hideTitle>
          <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
            <RadioGroup
              dir={langDir(lang)}
              name="wave-vat"
              legend={copy.vatQuestion}
              options={[
                ['yes', copy.yes],
                ['no', copy.no],
                ['unsure', copy.notSure],
              ]}
              value={vat}
              onChange={setVat}
              error={errors.vat ? copy.errors.vat : undefined}
            />

            <fieldset className="flex min-w-0 flex-col gap-1.5" disabled={vat === 'no'}>
              <legend className="float-start text-[0.8125rem] font-medium text-foreground">{copy.revenueQuestion}</legend>
              <p className="text-xs text-muted-foreground">{copy.revenueHint}</p>
              <FieldRow cols={4} pairs>
                {ZATCA_REVENUE_YEARS.map((year) => {
                  const id = `wave-revenue-${year}`
                  const bad = errors.years.includes(year)
                  return (
                    <div key={year} className="flex min-w-0 flex-col gap-1">
                      <label htmlFor={id} className="text-xs text-muted-foreground">
                        {copy.revenueLabel(digits(String(year)))}
                        <span className="sr-only"> ({digits(String(year))})</span>
                      </label>
                      <Input
                        id={id}
                        dir="ltr"
                        inputMode="decimal"
                        autoComplete="off"
                        maxLength={20}
                        aria-invalid={bad || undefined}
                        className="tabular-nums rtl:text-end"
                        value={revenues[year]}
                        onChange={(e) => setRevenues((r) => ({ ...r, [year]: e.target.value }))}
                      />
                      {bad ? <FieldError>{copy.errors.invalidYear(digits(String(year)))}</FieldError> : null}
                    </div>
                  )
                })}
              </FieldRow>
              {errors.revenue ? <FieldError>{copy.errors.revenue}</FieldError> : null}
            </fieldset>

            <RadioGroup
              dir={langDir(lang)}
              name="wave-notified"
              legend={copy.notifiedQuestion}
              options={[
                ['yes', copy.yes],
                ['no', copy.no],
                ['unsure', copy.notSure],
              ]}
              value={notified}
              onChange={setNotified}
            />

            <Button type="submit" className="self-start">
              {copy.submit}
            </Button>
          </form>
        </ToolPanel>

        {result ? (
          <section
            ref={resultRef}
            tabIndex={-1}
            aria-labelledby="wave-result-title"
            aria-live="polite"
            data-tool-result=""
            className="flex scroll-mt-20 flex-col gap-3 rounded-md border border-border bg-card p-4 outline-none"
          >
            <h2 id="wave-result-title" className="sr-only">
              {copy.resultTitle}
            </h2>
            <h3 className="font-[family-name:var(--font-qaftr-display)] text-lg font-bold text-foreground">
              {fill(copy.status[result.status], { wave: digits(String(result.wave ?? '')) })}
            </h3>

            {result.deadline && result.daysRemaining !== null ? (
              <div
                className={cn(
                  'flex flex-wrap items-center gap-3 rounded-md px-3 py-2.5',
                  result.status === 'overdue' ? 'bg-destructive/10' : 'bg-accent',
                )}
              >
                <CalendarClockIcon className="size-5 shrink-0 text-primary" aria-hidden />
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-6">
                  <p className="text-sm text-muted-foreground">
                    {copy.deadlineLabel}: <strong className="text-foreground">{formatSaDate(result.deadline, lang)}</strong>
                  </p>
                  {result.status === 'overdue' ? (
                    <p className="font-semibold text-destructive">
                      {copy.daysOverdue(formatSaNumber(-result.daysRemaining, lang))}
                    </p>
                  ) : result.daysRemaining === 0 ? (
                    <p className="font-semibold text-foreground">{copy.deadlineToday}</p>
                  ) : (
                    <p className="flex items-baseline gap-2">
                      <span
                        data-testid="wave-days"
                        className="text-2xl font-bold tabular-nums text-primary"
                      >
                        {formatSaNumber(result.daysRemaining, lang)}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {result.daysRemaining === 1 ? copy.daysLeftOne : copy.daysLeft}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5 text-[0.8125rem] text-muted-foreground">
              {result.triggeringYears.length ? (
                <p>
                  {fill(copy.triggeringYears, {
                    years: result.triggeringYears.map((y) => digits(String(y))).join(lang === 'ar' ? '، ' : ', '),
                  })}
                </p>
              ) : null}
              {result.mayBeEarlierWave ? <p>{copy.earlierWave}</p> : null}
              {result.status === 'overdue' ? <p>{copy.overdueBody}</p> : null}
              {result.status === 'below-threshold' ? <p>{copy.belowBody}</p> : null}
              {result.status === 'not-registered' ? <p>{copy.notRegisteredBody}</p> : null}
              {result.status !== 'not-registered' ? (
                <p>{copy.notifiedCaveat}</p>
              ) : null}
            </div>

            {result.status === 'due' || result.status === 'overdue' ? (
              <div className="border-t border-border pt-3">
                <h4 className="text-sm font-semibold text-foreground">{copy.nextStepsTitle}</h4>
                <ol className="mt-1 list-decimal space-y-1 ps-5 text-[0.8125rem] text-muted-foreground">
                  {copy.nextSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            ) : null}

            {reminder ? (
              <section
                aria-labelledby="wave-reminder-title"
                data-testid="wave-reminder"
                className="border-t border-border pt-3"
              >
                <h4 id="wave-reminder-title" className="text-sm font-semibold text-foreground">
                  {copy.reminder.title}
                </h4>
                <p className="text-[0.8125rem] text-muted-foreground">{copy.reminder.body}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-auto min-h-8 max-w-full whitespace-normal py-1.5 text-start"
                    onClick={downloadIcs}
                  >
                    <DownloadIcon className="size-4 shrink-0" aria-hidden />
                    {copy.reminder.ics}
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-auto min-h-8 max-w-full whitespace-normal py-1.5 text-start"
                  >
                    <a
                      href={reminder.googleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="no-underline"
                      onClick={() => trackReminder('wave_reminder_google')}
                    >
                      <CalendarPlusIcon className="size-4 shrink-0" aria-hidden />
                      {copy.reminder.google}
                    </a>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-auto min-h-8 max-w-full whitespace-normal py-1.5 text-start"
                  >
                    <a
                      href={reminder.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="no-underline"
                      onClick={() => trackReminder('wave_reminder_whatsapp')}
                    >
                      <WhatsAppIcon className="size-5 shrink-0" />
                      {copy.reminder.whatsapp}
                    </a>
                  </Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{copy.reminder.privacy}</p>
                {signedIn ? null : (
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-muted-foreground">
                    <span>{copy.reminder.signupBody}</span>
                    <button
                      type="button"
                      className="font-medium text-primary underline-offset-4 hover:underline"
                      onClick={() => setSignupOpen(true)}
                    >
                      {copy.reminder.signupCta}
                    </button>
                  </p>
                )}
              </section>
            ) : null}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3">
              <Button asChild>
                <Link
                  to="/tools/fatora"
                  search={search}
                  onClick={() =>
                    track('cta_click', { cta: 'create_invoice', cta_location: 'wave_result' })
                  }
                >
                  {copy.resultCta}
                </Link>
              </Button>
              <Link to="/guides/zatca-wave-25" search={search} className={cn(toolLink, 'text-[0.8125rem]')}>
                {copy.guideLink}
              </Link>
              <p className="basis-full text-xs text-muted-foreground">{copy.resultCtaBody}</p>
            </div>
          </section>
        ) : (
          <ToolPanel title={copy.resultTitle} hideTitle result className="self-stretch">
            <ResultEmpty>{copy.resultEmpty}</ResultEmpty>
          </ToolPanel>
        )}
      </ToolColumns>
      <ToolMore
        lang={lang}
        note={
          <>
            <p>
              <span className="font-medium text-foreground">{copy.notifyTitle}.</span> {copy.notifyBody}{' '}
              <a href={mailto} className={toolLink}>
                {copy.notifyCta}
              </a>
            </p>
            <p className="mt-1">{copy.disclaimer}</p>
          </>
        }
      />
      <AuthGateDialog
        lang={lang}
        open={signupOpen}
        onClose={() => setSignupOpen(false)}
        onSuccess={() => setSignupOpen(false)}
        initialMode="signup"
        context="general"
      />
    </section>
  )
}
