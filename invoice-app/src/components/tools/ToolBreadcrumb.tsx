import { Link } from "@tanstack/react-router";
import type { MarketingLang } from "#/lib/marketing/lang";
import { getToolsCopy } from "#/lib/tools/copy";

type ToolBreadcrumbProps = {
  lang: MarketingLang;
  /** Current tool; leave out on the hub itself. */
  current?: string;
};

export function ToolBreadcrumb({ lang, current }: ToolBreadcrumbProps) {
  const copy = getToolsCopy(lang);
  const search = lang === "en" ? { lang: "en" as const } : {};
  const linkClass = "!text-primary hover:!underline";

  return (
    <nav aria-label={lang === "ar" ? "مسار التنقل" : "Breadcrumb"}>
      <p className="mb-2 text-xs text-muted-foreground [.qaftr-tool_&]:mb-0 [.qaftr-tool_&]:truncate">
        <Link to="/" search={search} className={linkClass}>
          {lang === "ar" ? "قافتر" : "Qaftr"}
        </Link>{" "}
        /{" "}
        {current ? (
          <>
            <Link to="/tools" search={search} className={linkClass}>
              {copy.breadcrumbRoot}
            </Link>{" "}
            / {current}
          </>
        ) : (
          copy.breadcrumbRoot
        )}
      </p>
    </nav>
  );
}
