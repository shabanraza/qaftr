import type { ReactNode } from 'react'
import { ToolPage } from '#/components/tools/ToolPage'
import { AeBreadcrumb } from '#/components/ae/AeBreadcrumb'
import { getAeCopy } from '#/lib/ae/copy'
import type { MarketingLang } from '#/lib/marketing/lang'

type AeToolShellProps = {
  lang: MarketingLang
  crumb: string
  title: string
  subtitle: string
  faqTitle?: string
  faq?: { question: string; answer: string }[]
  /** UAE 2027 deadline strip (off on the readiness checker itself). */
  deadline?: boolean
  children: ReactNode
}

/** ToolPage with the UAE breadcrumb and disclaimer. */
export function AeToolShell({
  lang,
  crumb,
  title,
  subtitle,
  faqTitle,
  faq,
  deadline = true,
  children,
}: AeToolShellProps) {
  return (
    <ToolPage
      lang={lang}
      breadcrumb={<AeBreadcrumb lang={lang} current={crumb} />}
      title={title}
      subtitle={subtitle}
      faqTitle={faqTitle}
      faq={faq}
      deadline={deadline}
      disclaimer={getAeCopy(lang).disclaimer}
    >
      {children}
    </ToolPage>
  )
}
