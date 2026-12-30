import { createFileRoute } from '@tanstack/react-router'
import { ToolBreadcrumb } from '#/components/tools/ToolBreadcrumb'
import { ToolPage } from '#/components/tools/ToolPage'
import { ZatcaXmlValidator } from '#/components/tools/ZatcaXmlValidator'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildSaPageHead } from '#/lib/sa/pages'
import { getXmlValidatorCopy } from '#/lib/sa/xml-validator-copy'

export const Route = createFileRoute('/tools/zatca-xml-validator')({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => buildSaPageHead('zatca-xml-validator', resolveLang(match.search)),
  component: ZatcaXmlValidatorPage,
})

function ZatcaXmlValidatorPage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const copy = getXmlValidatorCopy(lang)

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
      <ZatcaXmlValidator lang={lang} />
    </ToolPage>
  )
}
