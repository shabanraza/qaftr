import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { Button } from '#/components/ui/button'
import { t } from '#/lib/marketing/i18n'
import type { MarketingLang } from '#/lib/marketing/lang'

/**
 * Top of the home page: one headline, one action, and the product itself (the
 * free invoice tool, passed in) as the picture. The three steps follow it.
 */
export function HomeHero({ lang, cta, children }: { lang: MarketingLang; cta: string; children: ReactNode }) {
  const copy = t(lang).home
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  return (
    <>
      <section className="qaftr-band">
        <div className="qaftr-wrap pb-12 pt-12 md:pt-16 lg:pb-20">
          <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
            <h1 className="qaftr-h1">
              {`${copy.title} ${copy.titleAccent}`.replace('Phase 1', 'Phase\u00a01')}
            </h1>
            <p className="qaftr-lead mt-5 max-w-2xl text-white/85">{copy.subtitle}</p>
            <Button asChild size="lg" className="qaftr-btn-primary mt-8 h-12 px-7 text-base">
              <Link to="/" search={search} hash="invoice-tool" data-cta="hero_invoice">
                {cta}
              </Link>
            </Button>
          </div>
          <div className="mx-auto mt-10 max-w-[62rem] md:mt-14">{children}</div>
        </div>
      </section>

      <div className="border-b border-border bg-card">
        <ol className="qaftr-wrap grid max-w-6xl gap-x-10 gap-y-6 py-10 sm:grid-cols-3 md:py-12">
          {copy.steps.map((step) => (
            <li key={step.num} className="flex gap-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-primary" aria-hidden>
                {step.num}
              </span>
              <div>
                <h2 className="qaftr-h3">{step.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </>
  )
}
