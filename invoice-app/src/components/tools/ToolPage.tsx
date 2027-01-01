import type { ReactNode } from 'react'
import { MarketingLayout } from '#/components/marketing/MarketingLayout'
import { ToolFaqSection } from '#/components/tools/ToolFaqSection'
import type { ToolFaqItem } from '#/components/tools/ToolFaqSection'
import { langDir } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'

type ToolPageProps = {
  lang: MarketingLang
  breadcrumb: ReactNode
  title: string
  subtitle: string
  faqTitle?: string
  faq?: ToolFaqItem[]
  /** Small print after the FAQ. */
  disclaimer?: string
  /** Deadline strip; off on the page the strip links to. */
  deadline?: boolean
  /**
   * `focus` (calculators, checkers, the hub): a narrow centred column with room
   * to breathe. `form` (document generators): wider, with a compact title so the
   * long form still starts on the first screen.
   */
  layout?: 'focus' | 'form'
  children: ReactNode
}

/** Shell of the hub and every free tool, Saudi and UAE. Styles: `.qaftr-tool` in styles.css. */
export function ToolPage({
  lang,
  breadcrumb,
  title,
  subtitle,
  faqTitle,
  faq,
  disclaimer,
  deadline = true,
  layout = 'focus',
  children,
}: ToolPageProps) {
  return (
    <MarketingLayout lang={lang} deadline={deadline}>
      <div dir={langDir(lang)} lang={lang} data-layout={layout} className="qaftr-tool">
        <header className="qaftr-wrap qaftr-tool-head">
          {breadcrumb}
          <h1 className="qaftr-tool-title">{title}</h1>
          <p className="qaftr-tool-intro">{subtitle}</p>
        </header>
        {children}
        {faq?.length && faqTitle ? <ToolFaqSection title={faqTitle} items={faq} /> : null}
        {disclaimer ? <p className="qaftr-wrap pb-6 text-center text-xs text-muted-foreground">{disclaimer}</p> : null}
      </div>
    </MarketingLayout>
  )
}
