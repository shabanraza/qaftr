import { createFileRoute } from "@tanstack/react-router";
import { MarketingLayout } from "#/components/marketing/MarketingLayout";
import { GosiCalculatorTool } from "#/components/tools/GosiCalculatorTool";
import { ToolBreadcrumb } from "#/components/tools/ToolBreadcrumb";
import { ToolFaqSection, buildFaqSchema } from "#/components/tools/ToolFaqSection";
import { langDir, marketingSearchSchema, resolveLang } from "#/lib/marketing/lang";
import type { MarketingLang } from "#/lib/marketing/lang";
import { buildBreadcrumbSchema, buildJsonLdScript, buildMarketingHead } from "#/lib/marketing/seo";
import { getToolsCopy } from "#/lib/tools/copy";
import { getEmployerToolsCopy } from "#/lib/tools/employer-copy";

const PATH = "/tools/gosi-calculator";
const withLang = (path: string, lang: MarketingLang) => `${path}${lang === "en" ? "?lang=en" : ""}`;

export const Route = createFileRoute("/tools/gosi-calculator")({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => {
    const lang = resolveLang(match.search);
    const tools = getToolsCopy(lang);
    const copy = getEmployerToolsCopy(lang).gosi;
    const breadcrumb = buildBreadcrumbSchema([
      { name: lang === "ar" ? "قافتر" : "Qaftr", path: withLang("/", lang) },
      { name: tools.breadcrumbRoot, path: withLang("/tools", lang) },
      { name: tools.tools["gosi-calculator"].title, path: withLang(PATH, lang) },
    ]);

    return {
      ...buildMarketingHead({ ...copy.seo, path: PATH, lang, region: "sa" }),
      scripts: [breadcrumb, buildFaqSchema(copy.faq)].map(buildJsonLdScript),
    };
  },
  component: GosiCalculatorPage,
});

function GosiCalculatorPage() {
  const { lang: searchLang } = Route.useSearch();
  const lang = resolveLang({ lang: searchLang });
  const dir = langDir(lang);
  const tool = getToolsCopy(lang).tools["gosi-calculator"];
  const copy = getEmployerToolsCopy(lang).gosi;

  return (
    <MarketingLayout lang={lang} deadline>
      <div dir={dir} lang={lang} className="mx-auto max-w-6xl px-5 pb-4 pt-10 md:px-8">
        <ToolBreadcrumb lang={lang} current={tool.title} />
        <h1 className="font-[family-name:var(--font-qaftr-display)] text-3xl font-bold text-balance text-foreground md:text-4xl">
          {tool.title}
        </h1>
        <p className="mt-4 max-w-2xl text-muted-foreground">{tool.subtitle}</p>
      </div>

      <GosiCalculatorTool lang={lang} />

      <ToolFaqSection title={copy.faqTitle} items={copy.faq} />
    </MarketingLayout>
  );
}
