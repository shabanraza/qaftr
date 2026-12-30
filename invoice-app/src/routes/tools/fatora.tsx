import { createFileRoute } from '@tanstack/react-router'
import { MarketingLayout } from '#/components/marketing/MarketingLayout'
import { InstantInvoiceTool } from '#/components/instant-invoice/InstantInvoiceTool'
import { ToolBreadcrumb } from '#/components/tools/ToolBreadcrumb'
import { ToolFaqSection, buildFaqSchema } from '#/components/tools/ToolFaqSection'
import { langDir, marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'
import { getInstantInvoiceCopy } from '#/lib/instant-invoice/copy'
import { getToolsCopy } from '#/lib/tools/copy'
import { getFatoraFaq } from '#/lib/tools/fatora-faq'

export const Route = createFileRoute('/tools/fatora')({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    const seo = getToolsCopy(lang).seo.fatora

    return {
      ...buildMarketingHead({
        ...seo,
        path: '/tools/fatora',
        lang,
      }),
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify(buildFaqSchema(getFatoraFaq(lang))),
        },
      ],
    }
  },
  component: FatoraToolPage,
})

function FatoraToolPage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const dir = langDir(lang)
  const toolsCopy = getToolsCopy(lang)
  const tool = toolsCopy.tools.fatora
  const faqItems = getFatoraFaq(lang)

  return (
    <MarketingLayout lang={lang} deadline>
      <div
        dir={dir}
        lang={lang}
        className="qaftr-wrap grid items-start gap-x-14 gap-y-5 pb-12 pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)]"
      >
        <div>
          <ToolBreadcrumb lang={lang} current={tool.title} />
          <h1 className="qaftr-h2">{tool.title}</h1>
          <p className="mt-3 text-muted-foreground">{tool.subtitle}</p>
          <p className="mt-3 hidden text-xs text-muted-foreground lg:block">{getInstantInvoiceCopy(lang).disclaimer}</p>
        </div>
        <InstantInvoiceTool lang={lang} />
      </div>
      <ToolFaqSection
        title={lang === 'ar' ? 'أسئلة شائعة' : 'Frequently asked questions'}
        items={faqItems}
      />
    </MarketingLayout>
  )
}
