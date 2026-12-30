import { createFileRoute } from "@tanstack/react-router";
import { EndOfServiceCalculatorTool } from "#/components/tools/EndOfServiceCalculatorTool";
import { ToolBreadcrumb } from "#/components/tools/ToolBreadcrumb";
import { ToolPage } from "#/components/tools/ToolPage";
import { buildFaqSchema } from "#/components/tools/ToolFaqSection";
import { marketingSearchSchema, resolveLang } from "#/lib/marketing/lang";
import type { MarketingLang } from "#/lib/marketing/lang";
import { buildBreadcrumbSchema, buildJsonLdScript, buildMarketingHead } from "#/lib/marketing/seo";
import { getToolsCopy } from "#/lib/tools/copy";
import { getEmployerToolsCopy } from "#/lib/tools/employer-copy";

const PATH = "/tools/end-of-service-calculator";
const withLang = (path: string, lang: MarketingLang) => `${path}${lang === "en" ? "?lang=en" : ""}`;

export const Route = createFileRoute("/tools/end-of-service-calculator")({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => {
    const lang = resolveLang(match.search);
    const tools = getToolsCopy(lang);
    const copy = getEmployerToolsCopy(lang).endOfService;
    const breadcrumb = buildBreadcrumbSchema([
      { name: lang === "ar" ? "قافتر" : "Qaftr", path: withLang("/", lang) },
      { name: tools.breadcrumbRoot, path: withLang("/tools", lang) },
      { name: tools.tools["end-of-service-calculator"].title, path: withLang(PATH, lang) },
    ]);

    return {
      ...buildMarketingHead({ ...copy.seo, path: PATH, lang, region: "sa" }),
      scripts: [breadcrumb, buildFaqSchema(copy.faq)].map(buildJsonLdScript),
    };
  },
  component: EndOfServiceCalculatorPage,
});

function EndOfServiceCalculatorPage() {
  const { lang: searchLang } = Route.useSearch();
  const lang = resolveLang({ lang: searchLang });
  const tool = getToolsCopy(lang).tools["end-of-service-calculator"];
  const copy = getEmployerToolsCopy(lang).endOfService;

  return (
    <ToolPage
      lang={lang}
      breadcrumb={<ToolBreadcrumb lang={lang} current={tool.title} />}
      title={tool.title}
      subtitle={tool.subtitle}
      faqTitle={copy.faqTitle}
      faq={copy.faq}
    >
      <EndOfServiceCalculatorTool lang={lang} />
    </ToolPage>
  );
}
