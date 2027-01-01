import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { ProCardCta } from '#/components/marketing/ProCardCta'
import { SectionIntro } from '#/components/marketing/SectionIntro'
import { getBillingCopy } from '#/lib/billing/copy'
import { t } from '#/lib/marketing/i18n'
import type { MarketingLang } from '#/lib/marketing/lang'
import { cn } from '#/lib/utils'

type Cycle = 'monthly' | 'yearly'

/**
 * The public pricing section: Free beside Pro, centred. The monthly / yearly
 * choice only changes what is shown; checkout asks for the cycle itself.
 */
export function Pricing({ lang, freeCta, onSignUp }: { lang: MarketingLang; freeCta: ReactNode; onSignUp: () => void }) {
  const copy = t(lang).home
  const { free, pro } = copy
  const [cycle, setCycle] = useState<Cycle>('monthly')
  const yearly = cycle === 'yearly'
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  const name = useId()

  return (
    <section id="pricing" className="qaftr-section">
      <div className="qaftr-wrap max-w-4xl">
        <SectionIntro title={copy.pricingTitle}>{copy.pricingSubtitle}</SectionIntro>
        <div className="mx-auto mt-10 grid max-w-md gap-6 md:mt-12 md:max-w-none md:grid-cols-2">
          <Plan name={free.name} audience={free.audience}>
            <Price value={free.price} period={free.period} />
            {/* The same height as the Pro card's cycle note, so the buttons line up. */}
            <div className="h-6 md:h-[6rem]" />
            {freeCta}
            <Features items={free.features} className="mt-7 border-t border-border pt-6" />
          </Plan>

          <Plan name={pro.name} audience={pro.audience} className="border-2 border-primary">
            <Price
              testId="pro-price"
              value={yearly ? pro.priceYearly : pro.priceMonthly}
              period={yearly ? pro.periodYearly : pro.period}
            />
            <div className="mb-6 md:mb-0 md:min-h-[6rem]">
              <fieldset className="mt-3">
                <legend className="sr-only">{pro.cycle}</legend>
                <span className="inline-flex rounded-md bg-muted p-0.5">
                  {(['monthly', 'yearly'] as const).map((option) => (
                    <label
                      key={option}
                      className="cursor-pointer rounded-[6px] px-4 py-1.5 text-sm font-medium has-checked:bg-primary has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
                    >
                      <input
                        type="radio"
                        name={name}
                        value={option}
                        checked={cycle === option}
                        onChange={() => setCycle(option)}
                        className="sr-only"
                      />
                      {option === 'yearly' ? pro.billYearly : pro.billMonthly}
                    </label>
                  ))}
                </span>
              </fieldset>
              <p className="mt-2 text-sm text-muted-foreground">
                <span>{yearly ? pro.monthlyAlso(pro.priceMonthly) : pro.yearly(pro.priceYearly)}</span>
                {lang === 'ar' ? '، ' : '. '}
                {getBillingCopy(lang).yearlyHint}
              </p>
            </div>
            <ProCardCta lang={lang} onSignUp={onSignUp} />
            <div className="mt-7 border-t border-border pt-6">
              <Features items={pro.features} className="font-semibold" />
              <p className="mt-6 text-sm text-muted-foreground">{pro.includes}</p>
              {/* The first Free line is the monthly limit, which Pro lifts. */}
              <Features items={free.features.slice(1)} className="mt-3" />
              <ul className="mt-6 flex flex-col gap-2 border-t border-border pt-5 text-sm text-muted-foreground">
                {pro.billing.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </Plan>
        </div>
        <p className="mt-6 text-center text-sm">
          <Link to="/refund" search={search} className="!text-primary !underline underline-offset-4">
            {t(lang).footer.refund}
          </Link>
        </p>
      </div>
    </section>
  )
}

function Plan({ name, audience, className, children }: { name: string; audience: string; className?: string; children: ReactNode }) {
  const id = useId()
  return (
    <article aria-labelledby={id} className={cn('flex flex-col rounded-md border border-border bg-card p-6 md:p-8', className)}>
      <h3 id={id} className="text-xl font-bold">
        {name}
      </h3>
      <p className="mt-1 min-h-12 text-sm leading-relaxed text-muted-foreground">{audience}</p>
      {children}
    </article>
  )
}

function Price({ value, period, testId }: { value: string; period: string; testId?: string }) {
  return (
    <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
      <span data-testid={testId} className="text-5xl font-bold leading-tight tabular-nums text-primary">
        {value}
      </span>
      <span className="text-muted-foreground">{period}</span>
    </p>
  )
}

function Features({ items, className }: { items: string[]; className?: string }) {
  return (
    <ul className={cn('flex flex-col gap-3', className)}>
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
          {item}
        </li>
      ))}
    </ul>
  )
}
