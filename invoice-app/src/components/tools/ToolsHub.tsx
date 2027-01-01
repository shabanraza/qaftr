import { Link } from "@tanstack/react-router";
import {
  BadgeCheckIcon,
  BriefcaseIcon,
  CalculatorIcon,
  CalendarClockIcon,
  ClipboardCheckIcon,
  FileCode2Icon,
  FileMinusIcon,
  FileTextIcon,
  HandCoinsIcon,
  ReceiptIcon,
  ReceiptTextIcon,
  ScanQrCodeIcon,
  ScrollTextIcon,
  ShieldCheckIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AE_PAGE_PATHS } from "#/lib/ae/pages";
import { getAeCopy } from "#/lib/ae/copy";
import type { MarketingLang } from "#/lib/marketing/lang";
import { toArabicIndic } from "#/lib/sa/format";
import { getToolsCopy, TOOL_DEFINITIONS } from "#/lib/tools/copy";
import type { ToolGroup, ToolId } from "#/lib/tools/copy";

const TOOL_ICONS: Record<ToolId, LucideIcon> = {
  fatora: FileTextIcon,
  "vat-calculator": CalculatorIcon,
  "trn-checker": ShieldCheckIcon,
  "zatca-wave-checker": CalendarClockIcon,
  quotation: ScrollTextIcon,
  "receipt-voucher": ReceiptTextIcon,
  "credit-note": FileMinusIcon,
  "non-tax-invoice": ReceiptIcon,
  "zatca-qr": ScanQrCodeIcon,
  "zatca-xml-validator": FileCode2Icon,
  "end-of-service-calculator": BriefcaseIcon,
  "gosi-calculator": HandCoinsIcon,
  "salary-certificate": BadgeCheckIcon,
};

const GROUPS: ToolGroup[] = ["documents", "vat", "employees"];

const AE_TOOLS = [
  ["invoice-generator", FileTextIcon],
  ["vat-calculator", CalculatorIcon],
  ["trn-checker", ShieldCheckIcon],
  ["e-invoicing-readiness", ClipboardCheckIcon],
] as const;

/** Every free tool, grouped by what it is for. */
export function ToolsHub({ lang }: { lang: MarketingLang }) {
  const copy = getToolsCopy(lang);
  const ae = getAeCopy(lang);
  // The Saudi site writes Arabic-Indic digits; the UAE names use Latin ones.
  const digits = (text: string) => (lang === "ar" ? toArabicIndic(text) : text);
  const search = lang === "en" ? { lang: "en" as const } : {};

  return (
    <div>
      {GROUPS.map((group) => (
        <Group key={group} id={group} title={copy.hub.groups[group]}>
          <ul className="grid gap-x-10 sm:grid-cols-2">
            {TOOL_DEFINITIONS.filter((tool) => tool.group === group).map((tool) => (
              <ToolRow
                key={tool.id}
                href={tool.href}
                search={search}
                icon={TOOL_ICONS[tool.id]}
                title={copy.tools[tool.id].title}
                subtitle={copy.tools[tool.id].subtitle}
              />
            ))}
          </ul>
        </Group>
      ))}
      <Group
        id="uae"
        title={copy.hub.groups.uae}
        action={
          <Link to={AE_PAGE_PATHS.hub} search={search} className="text-sm font-medium !text-primary !underline underline-offset-4">
            {copy.hub.uaeAll}
          </Link>
        }
      >
        <ul className="grid gap-x-10 sm:grid-cols-2">
          {AE_TOOLS.map(([id, icon]) => (
            <ToolRow key={id} href={AE_PAGE_PATHS[id]} search={search} icon={icon} title={digits(ae.pageNames[id])} />
          ))}
        </ul>
      </Group>
    </div>
  );
}

/** A group's name in the side column, its tools beside it; a hairline between groups. */
function Group({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={`tools-${id}`}
      className="grid gap-x-10 gap-y-4 border-t border-border py-8 md:py-10 lg:grid-cols-[14rem_minmax(0,1fr)]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 lg:block lg:pt-3">
        <h2 id={`tools-${id}`} className="font-[family-name:var(--font-qaftr-display)] text-xl font-bold leading-relaxed text-foreground">
          {title}
        </h2>
        {action ? <p className="lg:mt-2">{action}</p> : null}
      </div>
      {children}
    </section>
  );
}

function ToolRow({
  href,
  search,
  icon: Icon,
  title,
  subtitle,
}: {
  href: string;
  search: { lang?: "en" };
  icon: LucideIcon;
  title: string;
  subtitle?: string;
}) {
  return (
    <li>
      <Link
        to={href as never}
        search={search as never}
        className="flex h-full gap-4 rounded-md p-3 !no-underline outline-none transition-colors hover:bg-card focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <Icon className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0">
          <span className="block font-semibold text-foreground">{title}</span>
          {subtitle ? <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{subtitle}</span> : null}
        </span>
      </Link>
    </li>
  );
}
