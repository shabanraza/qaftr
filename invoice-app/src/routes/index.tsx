import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { MarketingLayout } from '#/components/marketing/MarketingLayout'
import { AccountCta } from '#/components/marketing/AccountCta'
import { ProCardCta } from '#/components/marketing/ProCardCta'
import { ComparisonTable } from '#/components/marketing/ComparisonTable'
import { SampleDashboard } from '#/components/marketing/SampleDashboard'
import { SampleInvoice } from '#/components/marketing/SampleInvoice'
import { buildFaqSchema } from '#/components/tools/ToolFaqSection'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'
import { SUPPORT_EMAIL } from '#/lib/marketing/constants'
import { t, seoCopy } from '#/lib/marketing/i18n'
import { HOME_TOOLS, getHomeContent } from '#/lib/marketing/home-content'
import { buildJsonLdScript, buildMarketingHead } from '#/lib/marketing/seo'
import { InstantInvoiceTool } from '#/components/instant-invoice/InstantInvoiceTool'
import { AuthGateDialog } from '#/components/instant-invoice/AuthGateDialog'
import { getInstantInvoiceCopy } from '#/lib/instant-invoice/copy'
import { getBillingCopy } from '#/lib/billing/copy'
import { getToolsCopy } from '#/lib/tools/copy'
import { STATUS_TONE } from '#/lib/workspace/status-tone'
import { cn } from '#/lib/utils'
import { useSignedIn } from '#/lib/session-state'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'

const WAVE_25_SOURCE = {
  ar: 'https://zatca.gov.sa/ar/MediaCenter/News/Pages/Wave25-E-invoicing.aspx',
  en: 'https://zatca.gov.sa/en/MediaCenter/News/Pages/Wave25-E-invoicing.aspx',
} as const

/** The rows that decide the choice; the full table is on its own page. */
const COMPARISON_ROWS = ['price', 'no-signup', 'whatsapp', 'notes', 'phase2', 'accounting'] as const

const textLink = '!text-primary !underline underline-offset-4 decoration-primary/40 hover:decoration-primary'

export const Route = createFileRoute('/')({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    const seo = seoCopy(lang).home
    return {
      ...buildMarketingHead({ ...seo, path: '/', lang }),
      scripts: [buildJsonLdScript(buildFaqSchema(getHomeContent(lang).faq))],
    }
  },
  component: HomePage,
})

function HomePage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const copy = t(lang).home
  const home = getHomeContent(lang)
  const toolCopy = getInstantInvoiceCopy(lang)
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  const [signupOpen, setSignupOpen] = useState(false)
  // Account pitches are for signed-out visitors only.
  const signedIn = useSignedIn()

  const createInvoice = (dataCta: string, className?: string, variant?: 'outline') => (
    <Button asChild size="lg" variant={variant} className={cn(variant ? null : 'qaftr-btn-primary', className)}>
      <Link to="/" search={search} hash="invoice-tool" data-cta={dataCta}>
        {toolCopy.heroCta}
      </Link>
    </Button>
  )

  return (
    <MarketingLayout lang={lang} deadline flushFooter>
      <section className="qaftr-band">
        <div className="qaftr-wrap grid items-center gap-x-14 gap-y-9 py-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] lg:py-10">
          <div className="max-w-xl">
            <h1 className="qaftr-h1">
              {`${copy.title} ${copy.titleAccent}`.replace('Phase 1', 'Phase\u00a01')}
            </h1>
            <p className="qaftr-lead mt-5 text-white/85">{copy.subtitle}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              {createInvoice('#invoice-tool')}
              <AccountCta
                lang={lang}
                label={home.demo.secondaryCta}
                onSignUp={() => setSignupOpen(true)}
                size="lg"
                variant="outline"
                data-cta="hero_signup"
              />
            </div>
            {signedIn ? null : <p className="mt-4 text-sm text-white/80">{t(lang).cta.noCardNote}</p>}
          </div>
          <SampleInvoice lang={lang} className="qaftr-rise min-w-0" />
        </div>
      </section>

      <section className="pt-10 md:pt-14">
        <div className="qaftr-wrap mb-6 grid items-end gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
          <div>
            <h2 className="qaftr-h2">{home.demo.title}</h2>
            <p className="mt-2 text-muted-foreground">{signedIn ? home.demo.signedInHint : home.demo.hint}</p>
          </div>
          <ol className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
            {copy.steps.map((step) => (
              <li key={step.num} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white" aria-hidden>
                  {step.num}
                </span>
                <span className="text-sm">
                  <span className="block font-semibold leading-7">{step.title}</span>
                  <span className="text-muted-foreground">{step.body}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <InstantInvoiceTool lang={lang} showIntro={false} />
      </section>

      <section id="features" className="qaftr-section border-t border-border bg-card">
        <div className="qaftr-wrap">
          <h2 className="qaftr-h2">{home.features.title}</h2>
          <p className="qaftr-lead mt-2 text-muted-foreground">{home.features.subtitle}</p>
          <div className="mt-8 grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
            <SampleDashboard lang={lang} />
            <ul className="divide-y divide-border">
              {home.features.list.map((feature) => (
                <li key={feature.id} className="py-3.5 first:pt-0 last:pb-0">
                  <h3 className="qaftr-h3">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground">{feature.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <Phases lang={lang} />

      <section id="compare" className="qaftr-section border-t border-border bg-card">
        <div className="qaftr-wrap">
          <ComparisonTable lang={lang} rowIds={COMPARISON_ROWS} />
          <Link
            to="/e-invoicing-software-comparison-saudi-arabia"
            search={search}
            className={cn('mt-4 inline-block text-sm font-semibold', textLink)}
          >
            {home.comparisonCta}
          </Link>
        </div>
      </section>

      <section id="pricing" className="qaftr-section">
        <div className="qaftr-wrap grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
          <div>
            <h2 className="qaftr-h2">{copy.pricingTitle}</h2>
            <p className="mt-3 max-w-prose text-muted-foreground">{copy.pricingSubtitle}</p>
            <p className="mt-6 max-w-prose border-t border-border pt-4 text-sm text-muted-foreground">
              {copy.paymentNote}{' '}
              <Link to="/refund" search={search} className={textLink}>
                {t(lang).footer.refund}
              </Link>
            </p>
          </div>
          <div className="grid overflow-hidden rounded-md border border-border bg-card sm:grid-cols-2">
            <Plan
              name={copy.free.name}
              price={copy.free.price}
              period={copy.free.period}
              features={copy.free.features}
              cta={createInvoice('pricing_free', 'w-full', 'outline')}
            />
            <Plan
              name={copy.pro.name}
              price={copy.pro.priceMonthly}
              period={copy.pro.period}
              note={`${copy.pro.yearly(copy.pro.priceYearly)}${lang === 'ar' ? '، ' : '. '}${getBillingCopy(lang).yearlyHint}`}
              features={copy.pro.features}
              cta={<ProCardCta lang={lang} onSignUp={() => setSignupOpen(true)} />}
              className="border-t border-border bg-accent/60 sm:border-s sm:border-t-0"
            />
          </div>
        </div>
      </section>

      <FreeTools lang={lang} />

      <section id="faq" className="qaftr-section">
        <div className="qaftr-wrap">
          <h2 className="qaftr-h2">{home.faqTitle}</h2>
          <div className="mt-6 grid items-start gap-x-14 border-t border-border lg:grid-cols-2">
            {home.faq.map((item) => (
              <details key={item.question} className="group border-b border-border">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-3.5 font-semibold hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                  {item.question}
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <p className="max-w-[75ch] pb-4 text-muted-foreground">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="qaftr-band">
        <div className="qaftr-wrap flex flex-wrap items-center justify-between gap-x-12 gap-y-6 py-12">
          <div>
            <h2 className="qaftr-h2">{copy.ctaTitle}</h2>
            <p className="mt-2 text-white/85">{copy.ctaBody}</p>
          </div>
          {createInvoice('closing_invoice')}
        </div>
      </section>

      <AuthGateDialog
        lang={lang}
        open={signupOpen}
        onClose={() => setSignupOpen(false)}
        onSuccess={() => setSignupOpen(false)}
        initialMode="signup"
        context="general"
      />
    </MarketingLayout>
  )
}

/** What works today and what is still in beta, next to the date that decides it. */
function Phases({ lang }: { lang: MarketingLang }) {
  const { phases } = getHomeContent(lang)
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  return (
    <section id="zatca" className="qaftr-section">
      <div className="qaftr-wrap">
        <h2 className="qaftr-h2">{phases.title}</h2>
        <p className="qaftr-lead mt-2 max-w-[70ch] text-muted-foreground">{phases.subtitle}</p>
        <div className="mt-8 grid overflow-hidden rounded-md border border-border bg-card lg:grid-cols-2">
          <article className="flex flex-col p-5 md:p-7">
            <PhaseHeading name={t(lang).home.badgeZatca} status={phases.one.status} tone="good" />
            <p className="mt-3 text-muted-foreground">{phases.one.body}</p>
            <ul className="mt-4 flex flex-col gap-2">
              {phases.one.points.map((point) => (
                <li key={point} className="flex gap-2.5">
                  <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
                  {point}
                </li>
              ))}
            </ul>
            <p className="mt-auto pt-5">
              <Link to={phases.one.href as '/tools'} search={search} className={cn('font-semibold', textLink)}>
                {phases.one.linkLabel}
              </Link>
            </p>
          </article>
          <article className="flex flex-col border-t border-border p-5 md:p-7 lg:border-s lg:border-t-0">
            <PhaseHeading name={phases.two.name} status={phases.two.status} tone="waiting" />
            <p className="mt-3 text-muted-foreground">{phases.two.body}</p>
            <p className="mt-4">
              {phases.two.wave}{' '}
              <a href={WAVE_25_SOURCE[lang]} target="_blank" rel="noreferrer" className={textLink}>
                {phases.two.source}
              </a>
            </p>
            <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-5">
              <Button asChild>
                <Link to="/tools/zatca-wave-checker" search={search} data-cta="phase2_wave_check">
                  {phases.two.cta}
                </Link>
              </Button>
              <p className="text-sm text-muted-foreground">
                {phases.two.emailLead}{' '}
                <a href={`mailto:${SUPPORT_EMAIL}`} className={textLink} dir="ltr">
                  {SUPPORT_EMAIL}
                </a>
              </p>
            </div>
          </article>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{phases.disclaimer}</p>
      </div>
    </section>
  )
}

function PhaseHeading({ name, status, tone }: { name: string; status: string; tone: keyof typeof STATUS_TONE }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h3 className="text-lg font-semibold">{name}</h3>
      <Badge variant="outline" className={cn('border', STATUS_TONE[tone])}>
        {status}
      </Badge>
    </div>
  )
}

function Plan({
  name,
  price,
  period,
  note,
  features,
  cta,
  className,
}: {
  name: string
  price: string
  period: string
  note?: string
  features: string[]
  cta: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col p-5 md:p-7', className)}>
      <h3 className="font-semibold">{name}</h3>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
        <span className="text-4xl font-bold leading-tight text-primary">{price}</span>
        <span className="text-muted-foreground">{period}</span>
      </p>
      <p className="mt-1 min-h-6 text-sm text-muted-foreground">{note}</p>
      <ul className="mb-6 mt-4 flex flex-col gap-2">
        {features.map((feature) => (
          <li key={feature} className="flex gap-2.5">
            <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
            {feature}
          </li>
        ))}
      </ul>
      <div className="mt-auto">{cta}</div>
    </div>
  )
}

function FreeTools({ lang }: { lang: MarketingLang }) {
  const { resources, groups } = getHomeContent(lang)
  const { tools } = getToolsCopy(lang)
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  const guides = resources.items.filter((item) => item.group === 'guides')
  return (
    <section id="resources" className="qaftr-section border-t border-border bg-card">
      <div className="qaftr-wrap">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
          <h2 className="qaftr-h2">{resources.title}</h2>
          <Link to="/tools" search={search} className={cn('font-semibold', textLink)}>
            {resources.items.find((item) => item.href === '/tools')?.label}
          </Link>
        </div>
        <ul className="mt-6 grid gap-x-10 border-t border-border sm:grid-cols-2 lg:grid-cols-3">
          {HOME_TOOLS.map((slug) => (
            <li key={slug} className="border-b border-border">
              <Link to={`/tools/${slug}` as '/tools'} search={search} className="group block h-full py-4">
                <span className="qaftr-h3 block text-primary group-hover:underline group-hover:underline-offset-4">{tools[slug].title}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{tools[slug].subtitle}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <span className="font-semibold">{groups.guides}</span>
          {guides.map((guide) => (
            <Link key={guide.href} to={guide.href as '/tools'} search={search} className={textLink}>
              {guide.label}
            </Link>
          ))}
        </p>
      </div>
    </section>
  )
}
