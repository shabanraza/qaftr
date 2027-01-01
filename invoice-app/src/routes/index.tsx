import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { Check } from 'lucide-react'
import { MarketingLayout } from '#/components/marketing/MarketingLayout'
import { Pricing } from '#/components/marketing/Pricing'
import { ComparisonTable } from '#/components/marketing/ComparisonTable'
import { FeatureMap } from '#/components/marketing/FeatureMap'
import { SectionIntro } from '#/components/marketing/SectionIntro'
import { HomeHero } from '#/components/marketing/HomeHero'
import { ToolFaqSection, buildFaqSchema } from '#/components/tools/ToolFaqSection'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'
import { SUPPORT_EMAIL } from '#/lib/marketing/constants'
import { t, seoCopy } from '#/lib/marketing/i18n'
import { HOME_TOOLS, getHomeContent } from '#/lib/marketing/home-content'
import { buildJsonLdScript, buildMarketingHead } from '#/lib/marketing/seo'
import { InstantInvoiceTool } from '#/components/instant-invoice/InstantInvoiceTool'
import { AuthGateDialog } from '#/components/instant-invoice/AuthGateDialog'
import { SignInPrompt } from '#/components/auth/SignInPrompt'
import { safeSignInTarget } from '#/lib/auth-guard'
import { getInstantInvoiceCopy } from '#/lib/instant-invoice/copy'
import { getToolsCopy } from '#/lib/tools/copy'
import { STATUS_TONE } from '#/lib/workspace/status-tone'
import { cn } from '#/lib/utils'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'

const WAVE_25_SOURCE = {
  ar: 'https://zatca.gov.sa/ar/MediaCenter/News/Pages/Wave25-E-invoicing.aspx',
  en: 'https://zatca.gov.sa/en/MediaCenter/News/Pages/Wave25-E-invoicing.aspx',
} as const

/** The rows that decide the choice; the full table is on its own page. */
const COMPARISON_ROWS = ['price', 'no-signup', 'whatsapp', 'notes', 'phase2', 'accounting'] as const

const textLink = '!text-primary !underline underline-offset-4 decoration-primary/40 hover:decoration-primary'

const homeSearchSchema = marketingSearchSchema.extend({
  /** Private page a signed-out visitor asked for; opens the sign-in dialog. */
  signin: z.string().optional().catch(undefined).transform(safeSignInTarget),
})

export const Route = createFileRoute('/')({
  validateSearch: homeSearchSchema,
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
  const { lang: searchLang, signin } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const copy = t(lang).home
  const home = getHomeContent(lang)
  const toolCopy = getInstantInvoiceCopy(lang)
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  const [signupOpen, setSignupOpen] = useState(false)

  const createInvoice = (dataCta: string, className?: string, variant?: 'outline') => (
    <Button asChild size="lg" variant={variant} className={cn(variant ? null : 'qaftr-btn-primary', className)}>
      <Link to="/" search={search} hash="invoice-tool" data-cta={dataCta}>
        {toolCopy.heroCta}
      </Link>
    </Button>
  )

  return (
    <MarketingLayout lang={lang} deadline flushFooter>
      <HomeHero lang={lang} cta={toolCopy.heroCta}>
        <InstantInvoiceTool lang={lang} onBand />
      </HomeHero>

      <section id="features" className="qaftr-section bg-card">
        <div className="qaftr-wrap">
          <SectionIntro title={home.features.title}>{home.features.subtitle}</SectionIntro>
          <FeatureMap lang={lang} />
        </div>
      </section>

      <Phases lang={lang} />

      <section id="compare" className="qaftr-section border-t border-border bg-card">
        <div className="qaftr-wrap max-w-6xl">
          <ComparisonTable lang={lang} rowIds={COMPARISON_ROWS} />
          <p className="mt-6 text-center">
            <Link
              to="/e-invoicing-software-comparison-saudi-arabia"
              search={search}
              className={cn('font-semibold', textLink)}
            >
              {home.comparisonCta}
            </Link>
          </p>
        </div>
      </section>

      <Pricing
        lang={lang}
        freeCta={createInvoice('pricing_free', 'w-full', 'outline')}
        onSignUp={() => setSignupOpen(true)}
      />

      <FreeTools lang={lang} />

      <ToolFaqSection id="faq" title={home.faqTitle} items={home.faq} />

      <section className="qaftr-band">
        <div className="qaftr-wrap qaftr-section flex flex-col items-center gap-6 text-center">
          <div>
            <h2 className="qaftr-h2">{copy.ctaTitle}</h2>
            <p className="qaftr-lead mt-3 text-white/85">{copy.ctaBody}</p>
          </div>
          {createInvoice('closing_invoice')}
        </div>
      </section>

      {signin ? <SignInPrompt lang={lang} target={signin} /> : null}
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
      <div className="qaftr-wrap max-w-6xl">
        <SectionIntro title={phases.title}>{phases.subtitle}</SectionIntro>
        <div className="mt-10 md:mt-12 grid overflow-hidden rounded-md border border-border bg-card lg:grid-cols-2">
          <article className="flex flex-col p-6 md:p-9">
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
          <article className="flex flex-col border-t border-border p-6 md:p-9 lg:border-s lg:border-t-0">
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
        <p className="mt-4 text-center text-sm text-muted-foreground">{phases.disclaimer}</p>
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

function FreeTools({ lang }: { lang: MarketingLang }) {
  const { resources, groups } = getHomeContent(lang)
  const { tools } = getToolsCopy(lang)
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  const guides = resources.items.filter((item) => item.group === 'guides')
  return (
    <section id="resources" className="qaftr-section border-t border-border bg-card">
      <div className="qaftr-wrap max-w-6xl">
        <SectionIntro title={resources.title} />
        <ul className="mt-10 grid gap-x-10 border-t border-border sm:grid-cols-2 lg:grid-cols-3">
          {HOME_TOOLS.map((slug) => (
            <li key={slug} className="border-b border-border">
              <Link to={`/tools/${slug}` as '/tools'} search={search} className="group block h-full py-6">
                <span className="qaftr-h3 block text-primary group-hover:underline group-hover:underline-offset-4">{tools[slug].title}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{tools[slug].subtitle}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-center">
          <Link to="/tools" search={search} className={cn('font-semibold', textLink)}>
            {resources.items.find((item) => item.href === '/tools')?.label}
          </Link>
        </p>
        <p className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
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
