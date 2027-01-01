import { createFileRoute } from '@tanstack/react-router'
import { CreditNoteTool } from '#/components/documents/CreditNoteTool'
import { ToolBreadcrumb } from '#/components/tools/ToolBreadcrumb'
import { ToolPage } from '#/components/tools/ToolPage'
import { getDocumentCopy } from '#/lib/documents/copy'
import { buildDocumentPageHead } from '#/lib/documents/pages'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'

export const Route = createFileRoute('/tools/credit-note')({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => buildDocumentPageHead('credit-note', resolveLang(match.search)),
  component: CreditNotePage,
})

function CreditNotePage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const all = getDocumentCopy(lang)
  const copy = all['credit-note']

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
      <CreditNoteTool lang={lang} />
    </ToolPage>
  )
}
