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
import { cn } from "#/lib/utils";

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

/** Every free tool on one screen, grouped by what it is for. */
export function ToolsHub({ lang }: { lang: MarketingLang }) {
  const copy = getToolsCopy(lang);
  const ae = getAeCopy(lang);
  // The Saudi site writes Arabic-Indic digits; the UAE names use Latin ones.
  const digits = (text: string) => (lang === "ar" ? toArabicIndic(text) : text);
  const search = lang === "en" ? { lang: "en" as const } : {};

  return (
    <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
      {GROUPS.map((group) => (
        <Group key={group} id={group} title={copy.hub.groups[group]}>
          <ul className="divide-y divide-border">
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
        className="lg:col-span-3"
        action={
          <Link to={AE_PAGE_PATHS.hub} search={search} className="text-xs font-medium !text-primary hover:!underline">
            {copy.hub.uaeAll}
          </Link>
        }
      >
        <ul className="grid divide-border max-sm:divide-y sm:grid-cols-2 lg:grid-cols-4">
          {AE_TOOLS.map(([id, icon]) => (
            <ToolRow key={id} href={AE_PAGE_PATHS[id]} search={search} icon={icon} title={digits(ae.pageNames[id])} />
          ))}
        </ul>
      </Group>
    </div>
  );
}

function Group({
  id,
  title,
  action,
  className,
  children,
}: {
  id: string;
  title: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={`tools-${id}`}
      className={cn("min-w-0 overflow-hidden rounded-md border border-border bg-card", className)}
    >
      <div className="flex items-center justify-between gap-4 border-b border-border bg-muted/50 px-3 py-2">
        <h2 id={`tools-${id}`} className="text-[0.8125rem] font-semibold text-foreground">
          {title}
        </h2>
        {action}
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
        className="flex gap-2.5 px-3 py-2.5 !no-underline outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-foreground">{title}</span>
          {subtitle ? <span className="block text-xs leading-relaxed text-muted-foreground">{subtitle}</span> : null}
        </span>
      </Link>
    </li>
  );
}
