import { createFileRoute } from '@tanstack/react-router'
import { ToolBreadcrumb } from '#/components/tools/ToolBreadcrumb'
import { ToolPage } from '#/components/tools/ToolPage'
import { ZatcaWaveChecker } from '#/components/tools/ZatcaWaveChecker'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildSaPageHead } from '#/lib/sa/pages'
import { getWaveCopy } from '#/lib/sa/wave-copy'

export const Route = createFileRoute('/tools/zatca-wave-checker')({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => buildSaPageHead('zatca-wave-checker', resolveLang(match.search)),
  component: ZatcaWaveCheckerPage,
})

function ZatcaWaveCheckerPage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const copy = getWaveCopy(lang)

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
      <ZatcaWaveChecker lang={lang} />
    </ToolPage>
  )
}
