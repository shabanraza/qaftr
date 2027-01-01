import { createFileRoute } from '@tanstack/react-router'
import { ReceiptVoucherTool } from '#/components/documents/ReceiptVoucherTool'
import { ToolBreadcrumb } from '#/components/tools/ToolBreadcrumb'
import { ToolPage } from '#/components/tools/ToolPage'
import { getDocumentCopy } from '#/lib/documents/copy'
import { buildDocumentPageHead } from '#/lib/documents/pages'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'

export const Route = createFileRoute('/tools/receipt-voucher')({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => buildDocumentPageHead('receipt-voucher', resolveLang(match.search)),
  component: ReceiptVoucherPage,
})

function ReceiptVoucherPage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const all = getDocumentCopy(lang)
  const copy = all['receipt-voucher']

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
      <ReceiptVoucherTool lang={lang} />
    </ToolPage>
  )
}
