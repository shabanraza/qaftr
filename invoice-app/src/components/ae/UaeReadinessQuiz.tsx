import { useEffect, useRef, useState } from 'react'
import { track } from '#/lib/analytics/track'
import { Link } from '@tanstack/react-router'
import { getUaeEInvoicingReadiness } from '@zatca/shared'
import type { UaeEInvoicingReadiness } from '@zatca/shared'
import { langDir } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'
import { SUPPORT_EMAIL } from '#/lib/marketing/constants'
import { getAeCopy } from '#/lib/ae/copy'
import {
  formatAeDate,
  langSearch,
  parseAmountInput,
  todayInUae,
} from '#/lib/ae/format'
import { AE_PAGE_PATHS } from '#/lib/ae/pages'
import { READINESS_QUESTIONS } from '#/lib/ae/readiness-quiz'
import type { ReadinessQuestion } from '#/lib/ae/readiness-quiz'
import { Button } from '#/components/ui/button'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { RadioGroup, RadioGroupItem } from '#/components/ui/radio-group'
import { ResultEmpty, ToolColumns, ToolPanel, choiceClass, toolLink } from '#/components/tools/ToolKit'
import { cn } from '#/lib/utils'

type Customers = 'b2b' | 'mixed' | 'b2c'
type Errors = Partial<Record<'gov' | 'customers' | 'revenue', boolean>>

type UaeReadinessQuizProps = {
  lang: MarketingLang
  /** YYYY-MM-DD; defaults to today's date in the UAE when the form is submitted. */
  today?: string
}

function ChoiceGroup<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  error,
  errorTestId,
  columns = '',
  dir,
}: {
  name: string
  legend: string
  options: ReadonlyArray<readonly [T, string]>
  value: T | null
  onChange: (value: T) => void
  error?: string
  errorTestId: string
  columns?: string
  dir: 'ltr' | 'rtl'
}) {
  const errorId = `${name}-error`
  return (
    <div data-testid="readiness-question" className="flex min-w-0 flex-col gap-1.5">
      <span id={`${name}-legend`} className="text-[0.8125rem] font-medium text-foreground">
        {legend}
      </span>
      <RadioGroup
        name={name}
        aria-labelledby={`${name}-legend`}
        aria-describedby={error ? errorId : undefined}
        dir={dir}
        value={value ?? ''}
        onValueChange={(next) => onChange(next as T)}
        className={cn('gap-1.5', columns)}
      >
        {options.map(([optionValue, label]) => (
          <Label
            key={optionValue}
            htmlFor={`${name}-${optionValue}`}
            className={choiceClass}
          >
            <RadioGroupItem
              id={`${name}-${optionValue}`}
              value={optionValue}
              data-testid={`${name}-${optionValue}`}
              className="sr-only"
            />
            {label}
          </Label>
        ))}
      </RadioGroup>
      {error ? (
        <FieldError id={errorId} data-testid={errorTestId}>
          {error}
        </FieldError>
      ) : null}
    </div>
  )
}

const questionNumber = (id: ReadinessQuestion) =>
  READINESS_QUESTIONS.indexOf(id) + 1

function fill(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '')
}

export function UaeReadinessQuiz({ lang, today }: UaeReadinessQuizProps) {
  const copy = getAeCopy(lang)
  const q = copy.readiness
  const search = langSearch(lang)
  const [gov, setGov] = useState<'yes' | 'no' | null>(null)
  const [customers, setCustomers] = useState<Customers | null>(null)
  const [revenue, setRevenue] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [result, setResult] = useState<UaeEInvoicingReadiness | null>(null)

  const isGov = gov === 'yes'
  // B2C-only sellers are out of scope whatever their revenue, so don't ask.
  const needsRevenue = !isGov && customers !== 'b2c'
  const resultRef = useRef<HTMLDivElement>(null)

  // On phones the result sits below the form, so bring it into view.
  useEffect(() => {
    const el = resultRef.current
    // jsdom (tests) has no scrollIntoView, so feature-check it.
    if (
      result &&
      el &&
      'scrollIntoView' in el &&
      typeof el.scrollIntoView === 'function'
    ) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [result])

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const revenueAed = parseAmountInput(revenue)
    const next: Errors = {
      gov: gov === null,
      customers: !isGov && customers === null,
      revenue: needsRevenue && (!Number.isFinite(revenueAed) || revenueAed < 0),
    }
    setErrors(next)
    if (next.gov || next.customers || next.revenue) {
      setResult(null)
      return
    }
    const readiness = getUaeEInvoicingReadiness({
      annualRevenueAed: needsRevenue ? revenueAed : 0,
      isGovernmentEntity: isGov,
      sellsB2BorB2G: isGov || customers !== 'b2c',
      sellsOnlyB2C: !isGov && customers === 'b2c',
      today: today ?? todayInUae(),
    })
    setResult(readiness)
    if (readiness) track('tool_used', { tool: 'uae_readiness_quiz', result: readiness.phase })
  }

  function reset() {
    setGov(null)
    setCustomers(null)
    setRevenue('')
    setErrors({})
    setResult(null)
  }

  const date = result?.mandatoryDate
    ? formatAeDate(result.mandatoryDate, lang)
    : null
  const subject = date
    ? fill(q.remindersSubject, { date })
    : q.remindersSubjectNoDate
  const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`

  return (
    <section className="qaftr-wrap pb-6">
      <ToolColumns>
        <ToolPanel title={q.formTitle} hideTitle>
          <form
            data-testid="readiness-form"
            onSubmit={submit}
            noValidate
            className="flex flex-col gap-4"
          >
            <ChoiceGroup
              dir={langDir(lang)}
              name="gov"
              legend={`${questionNumber('government')}. ${q.govQuestion}`}
              options={[
                ['yes', q.yes],
                ['no', q.no],
              ]}
              value={gov}
              onChange={setGov}
              error={errors.gov ? q.errors.gov : undefined}
              errorTestId="gov-error"
              columns="grid-cols-2"
            />

            {!isGov ? (
              <ChoiceGroup
                dir={langDir(lang)}
                name="customers"
                legend={`${questionNumber('customers')}. ${q.customersQuestion}`}
                options={[
                  ['b2b', q.customersB2b],
                  ['mixed', q.customersMixed],
                  ['b2c', q.customersB2c],
                ]}
                value={customers}
                onChange={setCustomers}
                error={errors.customers ? q.errors.customers : undefined}
                errorTestId="customers-error"
              />
            ) : null}

            {needsRevenue ? (
              <Field
                data-testid="readiness-question"
                data-invalid={errors.revenue || undefined}
              >
                <FieldLabel htmlFor="uae-revenue">
                  {questionNumber('revenue')}. {q.revenueQuestion}
                </FieldLabel>
                <Input
                  id="uae-revenue"
                  data-testid="revenue-input"
                  inputMode="decimal"
                  dir="ltr"
                  autoComplete="off"
                  maxLength={20}
                  className="tabular-nums"
                  placeholder={q.revenuePlaceholder}
                  value={revenue}
                  aria-invalid={errors.revenue || undefined}
                  aria-describedby={
                    errors.revenue ? 'revenue-error' : undefined
                  }
                  onChange={(e) => setRevenue(e.target.value)}
                />
                <FieldDescription>{q.revenueHint}</FieldDescription>
                {errors.revenue ? (
                  <FieldError id="revenue-error" data-testid="revenue-error">
                    {q.errors.revenue}
                  </FieldError>
                ) : null}
              </Field>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                data-testid="readiness-submit"
              >
                {q.submit}
              </Button>
              {result ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={reset}
                >
                  {q.reset}
                </Button>
              ) : null}
            </div>
          </form>
        </ToolPanel>

        <div aria-live="polite" ref={resultRef} className="min-w-0 scroll-mt-20 lg:self-stretch">
          {result ? (
            <div
              data-testid="readiness-result"
              data-tool-result=""
              className="flex flex-col gap-3 rounded-md border border-border bg-card p-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 className="text-sm font-semibold text-foreground">{q.resultTitle}</h2>
                <span
                  data-testid="readiness-status"
                  className={cn(
                    'text-[0.8125rem] font-semibold',
                    result.status === 'overdue-mandatory' ? 'text-destructive' : 'text-primary',
                  )}
                >
                  {q.status[result.status]}
                </span>
              </div>
              <p className="text-[0.8125rem] text-muted-foreground">{q.phases[result.phase]}</p>

              {date ? (
                <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 rounded-md bg-accent px-3 py-2.5">
                  <div>
                    <p className="text-xs text-muted-foreground">{q.mandatoryFrom}</p>
                    <p data-testid="readiness-date" className="text-lg font-bold text-foreground">
                      {date}
                    </p>
                  </div>
                  {result.status === 'upcoming' ? (
                    <p className="flex items-baseline gap-2">
                      <span data-testid="readiness-days" className="text-2xl font-bold tabular-nums text-primary">
                        {result.daysRemaining}
                      </span>
                      <span className="text-sm text-muted-foreground">{q.daysLeft}</span>
                    </p>
                  ) : null}
                </div>
              ) : null}

              {result.status === 'overdue-mandatory' ? <p className="text-sm">{q.overdueBody}</p> : null}
              {result.status === 'not-in-scope-yet' ? <p className="text-sm">{q.notInScopeBody}</p> : null}

              <div data-testid="readiness-asp" className="border-t border-border pt-3 text-[0.8125rem]">
                <h3 className="text-sm font-semibold text-foreground">{q.aspTitle}</h3>
                <p className="mt-0.5 text-muted-foreground">
              {result.aspAppointment.recommendation === 'appoint-now' &&
              result.aspAppointment.reportedDeadline
                ? fill(
                    result.aspAppointment.deadlinePassed
                      ? q.aspLargePassed
                      : q.aspLarge,
                    {
                      deadline: formatAeDate(
                        result.aspAppointment.reportedDeadline,
                        lang,
                      ),
                      alternate: result.aspAppointment
                        .alternateReportedDeadline
                        ? formatAeDate(
                            result.aspAppointment.alternateReportedDeadline,
                            lang,
                          )
                        : '',
                    },
                  )
                : result.aspAppointment.recommendation === 'plan-now'
                  ? q.aspPlan
                  : q.aspMonitor}
                </p>
              </div>

              {result.status !== 'not-in-scope-yet' ? (
                <div className="border-t border-border pt-3 text-[0.8125rem]">
                  <h3 className="text-sm font-semibold text-foreground">{q.stepsTitle}</h3>
                  <ol data-testid="readiness-steps" className="mt-1 list-decimal space-y-1 ps-5">
                    {q.steps.map((step) => (
                      <li key={step.title} className="text-muted-foreground">
                        <span className="font-medium text-foreground">{step.title}.</span> {step.body}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}

              <div className="border-t border-border pt-3 text-[0.8125rem]">
                <h3 className="text-sm font-semibold text-foreground">{q.remindersTitle}</h3>
                <p className="mt-0.5 text-muted-foreground">{q.remindersBody}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Button asChild>
                    <a data-testid="reminder-mailto" href={mailto}>
                      {q.remindersCta}
                    </a>
                  </Button>
                  <Link to={AE_PAGE_PATHS.guide} search={search} className={toolLink}>
                    {q.guideCta}
                  </Link>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{copy.verifyNote}</p>
            </div>
          ) : (
            <ToolPanel title={q.resultTitle} hideTitle className="h-full">
              <ResultEmpty>{q.resultEmpty}</ResultEmpty>
            </ToolPanel>
          )}
        </div>
      </ToolColumns>
    </section>
  )
}
