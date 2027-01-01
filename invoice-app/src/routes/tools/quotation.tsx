import { createFileRoute } from '@tanstack/react-router'
import { QuotationTool } from '#/components/documents/QuotationTool'
import { ToolBreadcrumb } from '#/components/tools/ToolBreadcrumb'
import { ToolPage } from '#/components/tools/ToolPage'
import { getDocumentCopy } from '#/lib/documents/copy'
import { buildDocumentPageHead } from '#/lib/documents/pages'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'

export const Route = createFileRoute('/tools/quotation')({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => buildDocumentPageHead('quotation', resolveLang(match.search)),
  component: QuotationPage,
})

function QuotationPage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const all = getDocumentCopy(lang)
  const copy = all['quotation']

  return (
    <ToolPage
      layout="form"
      lang={lang}
      breadcrumb={<ToolBreadcrumb lang={lang} current={copy.title} />}
      title={copy.title}
      subtitle={copy.subtitle}
      faqTitle={all.common.faqTitle}
      faq={copy.faq}
    >
      <QuotationTool lang={lang} />
    </ToolPage>
  )
}
