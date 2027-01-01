import { createFileRoute } from '@tanstack/react-router'
import { SalaryCertificateTool } from '#/components/documents/SalaryCertificateTool'
import { ToolBreadcrumb } from '#/components/tools/ToolBreadcrumb'
import { ToolPage } from '#/components/tools/ToolPage'
import { getDocumentCopy } from '#/lib/documents/copy'
import { buildDocumentPageHead } from '#/lib/documents/pages'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'

export const Route = createFileRoute('/tools/salary-certificate')({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => buildDocumentPageHead('salary-certificate', resolveLang(match.search)),
  component: SalaryCertificatePage,
})

function SalaryCertificatePage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const all = getDocumentCopy(lang)
  const copy = all['salary-certificate']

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
      <SalaryCertificateTool lang={lang} />
    </ToolPage>
  )
}
