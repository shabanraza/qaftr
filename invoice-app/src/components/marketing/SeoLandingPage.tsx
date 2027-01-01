import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { ComparisonTable } from '#/components/marketing/ComparisonTable'
import { MarketingLayout } from '#/components/marketing/MarketingLayout'
import { ToolFaqSection } from '#/components/tools/ToolFaqSection'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { langDir } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'
import type { SeoLandingSlug } from '#/lib/marketing/seo-landing-pages'
import { getSeoLandingPage } from '#/lib/marketing/seo-landing-pages'

type SeoLandingPageProps = {
  slug: SeoLandingSlug
  lang: MarketingLang
}

export function SeoLandingPage({ slug, lang }: SeoLandingPageProps) {
  const page = getSeoLandingPage(slug, lang)
  const dir = langDir(lang)
  const toolSearch = lang === 'en' ? { lang: 'en' as const } : {}

  return (
    <MarketingLayout lang={lang}>
      <section dir={dir} lang={lang} className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-3xl flex-col items-center px-5 py-16 text-center md:px-8 md:py-24">
          <Badge variant="outline" className="mb-5 h-auto whitespace-normal border-secondary/40 bg-accent text-primary">
            {page.eyebrow}
          </Badge>
          <h1 className="qaftr-h1">{page.heading}</h1>
          <p className="qaftr-lead mt-6 max-w-2xl text-muted-foreground">{page.intro}</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="qaftr-btn-primary">
              <Link to="/tools/fatora" search={toolSearch} className="no-underline">
                {page.cta}
                <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/tools" search={toolSearch} className="no-underline">
                {lang === 'ar' ? 'كل الأدوات' : 'All tools'}
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {page.comparison ? (
        <section dir={dir} lang={lang} className="mx-auto max-w-6xl px-5 pt-14 md:px-8">
          <ComparisonTable lang={lang} showHeading={false} />
        </section>
      ) : null}

      <div dir={dir} lang={lang} className="mx-auto max-w-5xl px-5 py-10 md:px-8 md:py-16">
        {page.sections.map((section) => (
          <section
            key={section.heading}
            className="grid gap-x-12 gap-y-3 border-b border-border py-8 last:border-0 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:py-10"
          >
            <h2 className="font-[family-name:var(--font-qaftr-display)] text-xl font-bold leading-relaxed text-foreground">
              {section.heading}
            </h2>
            <p className="max-w-[68ch] leading-8 text-muted-foreground">{section.body}</p>
          </section>
        ))}
      </div>

      <ToolFaqSection
        title={lang === 'ar' ? 'أسئلة شائعة' : 'Frequently asked questions'}
        items={page.faq}
      />

      <section
        dir={dir}
        lang={lang}
        className="mx-auto max-w-3xl px-5 pb-4 text-center md:px-8"
      >
        <h2 className="mb-4 font-[family-name:var(--font-qaftr-display)] text-xl font-bold text-foreground">
          {lang === 'ar' ? 'روابط ذات صلة' : 'Related pages'}
        </h2>
        <div className="flex flex-wrap justify-center gap-3">
          {page.related.map((item) => (
            <Button key={item.href} asChild variant="outline" size="sm">
              {/* Client-side navigation (preload, no full reload); keeps ?lang.
                  Related hrefs are plain strings; every target uses the
                  shared marketingSearchSchema, typed here via /tools/fatora. */}
              <Link
                to={item.href as '/tools/fatora'}
                search={toolSearch}
                className="no-underline"
              >
                {item.label}
              </Link>
            </Button>
          ))}
        </div>
      </section>
    </MarketingLayout>
  )
}
