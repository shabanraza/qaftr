import { createFileRoute } from '@tanstack/react-router'
import { ToolBreadcrumb } from '#/components/tools/ToolBreadcrumb'
import { ToolPage } from '#/components/tools/ToolPage'
import { ZatcaQrDecoder } from '#/components/tools/ZatcaQrDecoder'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildSaPageHead } from '#/lib/sa/pages'
import { getQrCopy } from '#/lib/sa/qr-copy'

export const Route = createFileRoute('/tools/zatca-qr')({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => buildSaPageHead('zatca-qr', resolveLang(match.search)),
  component: ZatcaQrPage,
})

function ZatcaQrPage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const copy = getQrCopy(lang)

  return (
    <ToolPage
      lang={lang}
      breadcrumb={<ToolBreadcrumb lang={lang} current={copy.pageName} />}
      title={copy.title}
      subtitle={copy.subtitle}
      faqTitle={copy.faqTitle}
      faq={copy.faq}
      deadline={false}
    >
      <ZatcaQrDecoder lang={lang} />
    </ToolPage>
  )
}
