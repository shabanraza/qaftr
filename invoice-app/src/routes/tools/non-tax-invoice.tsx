import { createFileRoute } from '@tanstack/react-router'
import { NonTaxInvoiceTool } from '#/components/documents/NonTaxInvoiceTool'
import { ToolBreadcrumb } from '#/components/tools/ToolBreadcrumb'
import { ToolPage } from '#/components/tools/ToolPage'
import { getDocumentCopy } from '#/lib/documents/copy'
import { buildDocumentPageHead } from '#/lib/documents/pages'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'

export const Route = createFileRoute('/tools/non-tax-invoice')({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => buildDocumentPageHead('non-tax-invoice', resolveLang(match.search)),
  component: NonTaxInvoicePage,
})

function NonTaxInvoicePage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const all = getDocumentCopy(lang)
  const copy = all['non-tax-invoice']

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
      <NonTaxInvoiceTool lang={lang} />
    </ToolPage>
  )
}
