import { createFileRoute } from "@tanstack/react-router";
import { ToolBreadcrumb } from "#/components/tools/ToolBreadcrumb";
import { ToolPage } from "#/components/tools/ToolPage";
import { buildFaqSchema } from "#/components/tools/ToolFaqSection";
import { VatCalculatorTool } from "#/components/tools/VatCalculatorTool";
import { marketingSearchSchema, resolveLang } from "#/lib/marketing/lang";
import { buildMarketingHead } from "#/lib/marketing/seo";
import { getToolsCopy } from "#/lib/tools/copy";

export const Route = createFileRoute("/tools/vat-calculator")({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => {
    const lang = resolveLang(match.search);
    const copy = getToolsCopy(lang);
    const seo = getToolsCopy(lang).seo["vat-calculator"];

    return {
      ...buildMarketingHead({
        ...seo,
        path: "/tools/vat-calculator",
        lang,
      }),
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(buildFaqSchema(copy.vatCalculator.faq)),
        },
      ],
    };
  },
  component: VatCalculatorPage,
});

function VatCalculatorPage() {
  const { lang: searchLang } = Route.useSearch();
  const lang = resolveLang({ lang: searchLang });
  const copy = getToolsCopy(lang);
  const tool = copy.tools["vat-calculator"];

  return (
    <ToolPage
      lang={lang}
      breadcrumb={<ToolBreadcrumb lang={lang} current={tool.title} />}
      title={tool.title}
      subtitle={tool.subtitle}
      faqTitle={copy.vatCalculator.faqTitle}
      faq={copy.vatCalculator.faq}
    >
      <VatCalculatorTool lang={lang} />
    </ToolPage>
  );
}
