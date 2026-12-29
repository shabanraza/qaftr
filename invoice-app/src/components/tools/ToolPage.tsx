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
  children,
}: ToolPageProps) {
  return (
    <MarketingLayout lang={lang} deadline={deadline}>
      <div dir={langDir(lang)} lang={lang} className="qaftr-tool">
        <header className="qaftr-wrap pt-3 pb-3">
          {breadcrumb}
          <h1 className="qaftr-tool-title">{title}</h1>
          <p className="mt-0.5 max-w-[120ch] text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
        </header>
        {children}
        {faq?.length && faqTitle ? <ToolFaqSection title={faqTitle} items={faq} wide /> : null}
        {disclaimer ? <p className="qaftr-wrap pb-10 text-xs text-muted-foreground">{disclaimer}</p> : null}
      </div>
    </MarketingLayout>
  )
}
