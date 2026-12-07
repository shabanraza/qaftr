import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon } from "lucide-react";
import {
  END_OF_SERVICE_REASONS,
  MAX_END_OF_SERVICE_WAGE,
  calculateEndOfService,
  parseLocaleDecimal,
  servicePeriodBetween,
} from "@zatca/shared";
import type { EndOfServiceReason, ServicePeriod } from "@zatca/shared";
import type { MarketingLang } from "#/lib/marketing/lang";
import { useTrackToolResult } from "#/lib/analytics/use-track-result";
import { formatToolMoney } from "#/lib/tools/copy";
import { getEmployerToolsCopy } from "#/lib/tools/employer-copy";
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
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "#/components/ui/field";
import { Input } from "#/components/ui/input";
import { NativeSelect, NativeSelectOption } from "#/components/ui/native-select";
import { Separator } from "#/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";

type EndOfServiceCalculatorToolProps = {
  lang: MarketingLang;
};

type PeriodMode = "dates" | "duration";

/** A whole number of years, months or days; empty counts as zero. */
function parsePart(text: string): number {
  if (!text.trim()) return 0;
  return parseLocaleDecimal(text);
}

export function EndOfServiceCalculatorTool({ lang }: EndOfServiceCalculatorToolProps) {
  const copy = getEmployerToolsCopy(lang).endOfService;
  const [wage, setWage] = useState("");
  const [mode, setMode] = useState<PeriodMode>("dates");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [years, setYears] = useState("");
  const [months, setMonths] = useState("");
  const [days, setDays] = useState("");
  const [reason, setReason] = useState<EndOfServiceReason>("employer_or_contract_end");

  const parsedWage = parseLocaleDecimal(wage);
  const tooLarge = parsedWage > MAX_END_OF_SERVICE_WAGE;
  const datesInvalid = mode === "dates" && Boolean(start && end) && servicePeriodBetween(start, end) === null;

  const result = useMemo(() => {
    if (!wage.trim() || Number.isNaN(parsedWage)) return null;
    const service: ServicePeriod | null =
      mode === "dates"
        ? servicePeriodBetween(start, end)
        : { years: parsePart(years), months: parsePart(months), days: parsePart(days) };
    if (!service) return null;
    return calculateEndOfService({ monthlyWage: parsedWage, service, reason });
  }, [wage, parsedWage, mode, start, end, years, months, days, reason]);

  useTrackToolResult(
    "end_of_service_calculator",
    result ? `${reason}:${result.monthlyWage}:${result.service.years}-${result.service.months}-${result.service.days}` : null,
    { result: reason },
  );

  const search = lang === "en" ? { lang: "en" as const } : {};
  const note = result ? (reason === "resignation" ? copy.notes.resignation[result.share] : copy.notes[reason]) : "";
  const emptyText = tooLarge ? copy.tooLargeHint : datesInvalid ? copy.invalidDatesHint : copy.emptyHint;

  return (
    <section className="mx-auto max-w-6xl px-5 pb-16 md:px-8">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
        <Card className="overflow-hidden border-border/80 py-0 shadow-sm">
          <CardHeader className="gap-2 border-b border-border/60 bg-muted/20 px-5 py-5">
            <Badge variant="outline" className="w-fit">
              {copy.chip}
            </Badge>
            <CardTitle className="font-[family-name:var(--font-qaftr-display)] text-xl">{copy.cardTitle}</CardTitle>
            <CardDescription>{copy.cardNote}</CardDescription>
          </CardHeader>
          <CardContent className="px-5 py-6">
            <FieldGroup className="gap-6">
              <Field>
                <FieldLabel htmlFor="eos-wage">{copy.wageLabel}</FieldLabel>
                <Input
                  id="eos-wage"
                  inputMode="decimal"
                  dir="ltr"
                  className="text-lg tabular-nums"
                  placeholder={copy.amountPlaceholder}
                  value={wage}
                  onChange={(e) => setWage(e.target.value)}
                />
                <FieldDescription>{copy.wageHint}</FieldDescription>
              </Field>

              <Field>
                <FieldLabel>{copy.periodModeLabel}</FieldLabel>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  value={mode}
                  onValueChange={(value) => {
                    if (value === "dates" || value === "duration") setMode(value);
                  }}
                  className="w-full"
                >
                  <ToggleGroupItem value="dates" className="flex-1">
                    {copy.modeDates}
                  </ToggleGroupItem>
                  <ToggleGroupItem value="duration" className="flex-1">
                    {copy.modeDuration}
                  </ToggleGroupItem>
                </ToggleGroup>
              </Field>

              {mode === "dates" ? (
                <div className="grid gap-6 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="eos-start">{copy.startLabel}</FieldLabel>
                    <Input id="eos-start" type="date" dir="ltr" value={start} onChange={(e) => setStart(e.target.value)} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="eos-end">{copy.endLabel}</FieldLabel>
                    <Input id="eos-end" type="date" dir="ltr" value={end} onChange={(e) => setEnd(e.target.value)} />
                  </Field>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-4">
                  <Field>
                    <FieldLabel htmlFor="eos-years">{copy.yearsLabel}</FieldLabel>
                    <Input id="eos-years" inputMode="numeric" dir="ltr" className="tabular-nums" value={years} onChange={(e) => setYears(e.target.value)} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="eos-months">{copy.monthsLabel}</FieldLabel>
                    <Input id="eos-months" inputMode="numeric" dir="ltr" className="tabular-nums" value={months} onChange={(e) => setMonths(e.target.value)} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="eos-days">{copy.daysLabel}</FieldLabel>
                    <Input id="eos-days" inputMode="numeric" dir="ltr" className="tabular-nums" value={days} onChange={(e) => setDays(e.target.value)} />
                  </Field>
                </div>
              )}

              <Field>
                <FieldLabel htmlFor="eos-reason">{copy.reasonLabel}</FieldLabel>
                <NativeSelect
                  id="eos-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value as EndOfServiceReason)}
                >
                  {END_OF_SERVICE_REASONS.map((r) => (
                    <NativeSelectOption key={r} value={r}>
                      {copy.reasons[r]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <Card className="relative overflow-hidden border-border/80 py-0 shadow-sm">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(circle_at_80%_0%,rgba(200,151,58,0.18),transparent_55%)]"
              aria-hidden
            />
            <CardHeader className="relative gap-2 px-5 py-5">
              <CardTitle className="font-[family-name:var(--font-qaftr-display)] text-xl">{copy.resultsTitle}</CardTitle>
            </CardHeader>
            <CardContent className="relative px-5 pb-2">
              {result ? (
                <dl className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-sm text-muted-foreground">{copy.period}</dt>
                    <dd data-testid="eos-period" className="text-lg font-semibold text-foreground">
                      {copy.formatPeriod(result.service)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-sm text-muted-foreground">{copy.firstFive}</dt>
                    <dd className="whitespace-nowrap text-lg font-semibold tabular-nums text-foreground">
                      {formatToolMoney(result.firstFiveYearsAward, lang)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-sm text-muted-foreground">{copy.later}</dt>
                    <dd className="whitespace-nowrap text-lg font-semibold tabular-nums text-foreground">
                      {formatToolMoney(result.laterYearsAward, lang)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-sm text-muted-foreground">{copy.fullAward}</dt>
                    <dd data-testid="eos-full" className="whitespace-nowrap text-lg font-semibold tabular-nums text-foreground">
                      {formatToolMoney(result.fullAward, lang)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-sm text-muted-foreground">{copy.shareLabel}</dt>
                    <dd className="text-lg font-semibold text-primary">{copy.shares[result.share]}</dd>
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-base font-medium text-foreground">{copy.payable}</dt>
                    <dd
                      data-testid="eos-payable"
                      className="font-[family-name:var(--font-qaftr-display)] text-3xl font-bold tabular-nums text-[var(--qaftr-gold-ink)]"
                    >
                      {formatToolMoney(result.payable, lang)}
                    </dd>
                  </div>
                  <p data-testid="eos-note" className="text-sm text-muted-foreground">
                    {note}
                  </p>
                  <p className="text-xs text-muted-foreground/80">{copy.methodNote}</p>
                </dl>
              ) : (
                <p data-testid="eos-empty" className="py-8 text-center text-sm text-muted-foreground">
                  {emptyText}
                </p>
              )}
            </CardContent>
            <CardFooter className="relative flex-col gap-3 px-5 pb-5 pt-4">
              <p className="w-full text-sm text-muted-foreground">{copy.ctaBody}</p>
              <Button asChild className="w-full" size="lg">
                <Link
                  to="/tools/fatora"
                  search={search}
                  hash="invoice-tool"
                  className="no-underline text-primary-foreground hover:text-primary-foreground"
                >
                  {copy.cta}
                  <ArrowUpRightIcon data-icon="inline-end" />
                </Link>
              </Button>
              <p className="w-full text-sm text-muted-foreground">
                {copy.relatedTitle}:{" "}
                {copy.related.map((item, index) => (
                  <span key={item.to}>
                    {index > 0 ? " · " : ""}
                    <Link to={item.to} search={search}>
                      {item.label}
                    </Link>
                  </span>
                ))}
              </p>
            </CardFooter>
          </Card>
          <p className="text-xs text-muted-foreground/80">{copy.disclaimer}</p>
        </div>
      </div>
    </section>
  );
}
