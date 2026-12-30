import { createFileRoute } from "@tanstack/react-router";
import { ToolBreadcrumb } from "#/components/tools/ToolBreadcrumb";
import { ToolPage } from "#/components/tools/ToolPage";
import { buildFaqSchema } from "#/components/tools/ToolFaqSection";
import { TrnCheckerTool } from "#/components/tools/TrnCheckerTool";
import { marketingSearchSchema, resolveLang } from "#/lib/marketing/lang";
import { buildMarketingHead } from "#/lib/marketing/seo";
import { getToolsCopy } from "#/lib/tools/copy";

export const Route = createFileRoute("/tools/trn-checker")({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => {
    const lang = resolveLang(match.search);
    const copy = getToolsCopy(lang);
    const seo = getToolsCopy(lang).seo["trn-checker"];

    return {
      ...buildMarketingHead({
        ...seo,
        path: "/tools/trn-checker",
        lang,
      }),
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(buildFaqSchema(copy.trnChecker.faq)),
        },
      ],
    };
  },
  component: TrnCheckerPage,
});

function TrnCheckerPage() {
  const { lang: searchLang } = Route.useSearch();
  const lang = resolveLang({ lang: searchLang });
  const copy = getToolsCopy(lang);
  const tool = copy.tools["trn-checker"];

  return (
    <ToolPage
      lang={lang}
      breadcrumb={<ToolBreadcrumb lang={lang} current={tool.title} />}
      title={tool.title}
      subtitle={tool.subtitle}
      faqTitle={copy.trnChecker.faqTitle}
      faq={copy.trnChecker.faq}
    >
      <TrnCheckerTool lang={lang} />
    </ToolPage>
  );
}
