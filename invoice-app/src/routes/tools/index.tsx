import { createFileRoute } from "@tanstack/react-router";
import { ToolBreadcrumb } from "#/components/tools/ToolBreadcrumb";
import { ToolMore } from "#/components/tools/ToolKit";
import { ToolPage } from "#/components/tools/ToolPage";
import { ToolsHub } from "#/components/tools/ToolsHub";
import { marketingSearchSchema, resolveLang } from "#/lib/marketing/lang";
import { buildMarketingHead } from "#/lib/marketing/seo";
import { getToolsCopy } from "#/lib/tools/copy";

export const Route = createFileRoute("/tools/")({
  validateSearch: marketingSearchSchema,
  head: ({ match }) => {
    const lang = resolveLang(match.search);
    const seo = getToolsCopy(lang).seo.hub;

    return buildMarketingHead({
      ...seo,
      path: "/tools",
      lang,
    });
  },
  component: ToolsHubPage,
});

function ToolsHubPage() {
  const { lang: searchLang } = Route.useSearch();
  const lang = resolveLang({ lang: searchLang });
  const copy = getToolsCopy(lang);

  return (
    <ToolPage
      lang={lang}
      breadcrumb={<ToolBreadcrumb lang={lang} />}
      title={copy.hub.title}
      subtitle={copy.hub.subtitle}
      disclaimer={copy.disclaimer}
    >
      <div className="qaftr-wrap pb-6">
        <ToolsHub lang={lang} />
        <ToolMore
          lang={lang}
          links={[
            {
              to: "/guides/zatca-wave-25",
              label:
                lang === "ar"
                  ? "دليل الموجة ٢٥: من يشملها وموعد ١ فبراير ٢٠٢٧"
                  : "ZATCA Wave 25 guide: who is in scope and the 1 February 2027 deadline",
            },
          ]}
        />
      </div>
    </ToolPage>
  );
}
