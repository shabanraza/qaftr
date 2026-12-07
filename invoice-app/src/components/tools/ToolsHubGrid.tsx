import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BadgeCheckIcon,
  BriefcaseIcon,
  CalculatorIcon,
  CalendarClockIcon,
  FileMinusIcon,
  FileCode2Icon,
  FileTextIcon,
  HandCoinsIcon,
  ReceiptIcon,
  ReceiptTextIcon,
  ScanQrCodeIcon,
  ScrollTextIcon,
  ShieldCheckIcon,
} from "lucide-react";
import type { MarketingLang } from "#/lib/marketing/lang";
import { getToolsCopy, TOOL_DEFINITIONS, type ToolId } from "#/lib/tools/copy";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";
import { cn } from "#/lib/utils";

const TOOL_ICONS: Record<ToolId, typeof FileTextIcon> = {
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

const ACCENT_STYLES: Record<(typeof TOOL_DEFINITIONS)[number]["accent"], string> = {
  green: "bg-primary/5",
  gold: "bg-[var(--qaftr-gold)]/5",
  sage: "bg-[var(--qaftr-sage)]/10",
};

type ToolsHubGridProps = {
  lang: MarketingLang;
};

export function ToolsHubGrid({ lang }: ToolsHubGridProps) {
  const copy = getToolsCopy(lang);
  const search = lang === "en" ? { lang: "en" as const } : {};

  return (
    <div className="grid gap-5 md:grid-cols-2">
      {TOOL_DEFINITIONS.map((tool, index) => {
        const meta = copy.tools[tool.id];
        const Icon = TOOL_ICONS[tool.id];
        return (
          <Card
            key={tool.id}
            className={cn(
              "group relative h-full gap-0 overflow-hidden py-0 shadow-sm transition-[transform,border-color] duration-300 focus-within:ring-2 focus-within:ring-ring/40 hover:-translate-y-0.5 hover:border-primary/30",
              ACCENT_STYLES[tool.accent],
            )}
            style={{ animationDelay: `${index * 80}ms` }}
          >
            <CardHeader className="gap-3 px-5 pt-5 pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex size-11 items-center justify-center rounded-xl bg-background/80 shadow-sm ring-1 ring-border/60">
                  <Icon className="size-5 text-primary" />
                </div>
                <Badge variant="secondary">{meta.badge}</Badge>
              </div>
              <CardTitle className="font-[family-name:var(--font-qaftr-display)] text-lg leading-snug text-foreground">
                {meta.title}
              </CardTitle>
              <CardDescription className="min-h-12 text-sm leading-relaxed">
                {meta.subtitle}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex-1 px-5 pt-3">
              <p className="text-xs text-muted-foreground">{meta.keywords}</p>
            </CardContent>
            <CardFooter className="mt-auto w-full px-5 pt-4 pb-5">
              <Button asChild variant="outline" className="w-full text-primary">
                {/* Stretched link: the whole card is the click target. */}
                <Link
                  to={tool.href as any}
                  search={search as any}
                  className="no-underline after:absolute after:inset-0 after:content-[''] focus-visible:ring-0"
                >
                  {copy.hub.cta}
                  <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                </Link>
              </Button>
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}
