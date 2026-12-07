import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon } from "lucide-react";
import { MAX_GOSI_AMOUNT, calculateGosi, parseLocaleDecimal } from "@zatca/shared";
import type { GosiNationality, GosiScheme } from "@zatca/shared";
import type { MarketingLang } from "#/lib/marketing/lang";
import { useTrackToolResult } from "#/lib/analytics/use-track-result";
import { todayInSaudi } from "#/lib/sa/format";
import { formatToolMoney } from "#/lib/tools/copy";
import { formatRate, getEmployerToolsCopy } from "#/lib/tools/employer-copy";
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
import { Separator } from "#/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";

type GosiCalculatorToolProps = {
  lang: MarketingLang;
  /** The day the rates are taken for, YYYY-MM-DD. Defaults to today in Saudi Arabia. */
  today?: string;
};

/** An optional amount: empty counts as zero. */
function parseOptional(text: string): number {
  return text.trim() ? parseLocaleDecimal(text) : 0;
}

export function GosiCalculatorTool({ lang, today }: GosiCalculatorToolProps) {
  const copy = getEmployerToolsCopy(lang).gosi;
  const [basic, setBasic] = useState("");
  const [housing, setHousing] = useState("");
  const [other, setOther] = useState("");
  const [nationality, setNationality] = useState<GosiNationality>("saudi");
  const [scheme, setScheme] = useState<GosiScheme>("legacy");
  const asOf = today ?? todayInSaudi();

  const parsedBasic = parseLocaleDecimal(basic);
  const parsedHousing = parseOptional(housing);
  const parsedOther = parseOptional(other);
  const tooLarge = [parsedBasic, parsedHousing, parsedOther].some((n) => n > MAX_GOSI_AMOUNT);

  const result = useMemo(() => {
    if (!basic.trim() || [parsedBasic, parsedHousing, parsedOther].some(Number.isNaN)) return null;
    return calculateGosi({
      basicSalary: parsedBasic,
      housingAllowance: parsedHousing,
      otherAllowances: parsedOther,
      nationality,
      scheme,
      asOf,
    });
  }, [basic, parsedBasic, parsedHousing, parsedOther, nationality, scheme, asOf]);

  const resultKind = nationality === "saudi" ? scheme : "non_saudi";
  useTrackToolResult(
    "gosi_calculator",
    result ? `${resultKind}:${result.grossSalary}:${result.contributoryWage}` : null,
    { result: resultKind },
  );

  const search = lang === "en" ? { lang: "en" as const } : {};
  const saudi = nationality === "saudi";

  const row = (label: string, value: string, rateBp?: number) => (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-sm text-muted-foreground">
        {label}
        {rateBp === undefined ? null : <span className="ms-2 tabular-nums text-foreground">{formatRate(rateBp, lang)}</span>}
      </dt>
      <dd className="whitespace-nowrap text-lg font-semibold tabular-nums text-foreground">{formatToolMoney(value, lang)}</dd>
    </div>
  );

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
                <FieldLabel htmlFor="gosi-basic">{copy.basicLabel}</FieldLabel>
                <Input
                  id="gosi-basic"
                  inputMode="decimal"
                  dir="ltr"
                  className="text-lg tabular-nums"
                  placeholder={copy.amountPlaceholder}
                  value={basic}
                  onChange={(e) => setBasic(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="gosi-housing">{copy.housingLabel}</FieldLabel>
                <Input
                  id="gosi-housing"
                  inputMode="decimal"
                  dir="ltr"
                  className="text-lg tabular-nums"
                  value={housing}
                  onChange={(e) => setHousing(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="gosi-other">{copy.otherLabel}</FieldLabel>
                <Input
                  id="gosi-other"
                  inputMode="decimal"
                  dir="ltr"
                  className="text-lg tabular-nums"
                  value={other}
                  onChange={(e) => setOther(e.target.value)}
                />
                <FieldDescription>{copy.otherHint}</FieldDescription>
              </Field>

              <Field>
                <FieldLabel>{copy.nationalityLabel}</FieldLabel>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  value={nationality}
                  onValueChange={(value) => {
                    if (value === "saudi" || value === "non_saudi") setNationality(value);
                  }}
                  className="w-full"
                >
                  <ToggleGroupItem value="saudi" className="flex-1">
                    {copy.saudi}
                  </ToggleGroupItem>
                  <ToggleGroupItem value="non_saudi" className="flex-1">
                    {copy.nonSaudi}
                  </ToggleGroupItem>
                </ToggleGroup>
                {saudi ? null : <FieldDescription>{copy.nonSaudiNote}</FieldDescription>}
              </Field>

              {saudi ? (
                <Field>
                  <FieldLabel>{copy.schemeLabel}</FieldLabel>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    value={scheme}
                    onValueChange={(value) => {
                      if (value === "legacy" || value === "new_entrant") setScheme(value);
                    }}
                    className="w-full"
                  >
                    <ToggleGroupItem value="legacy" className="flex-1">
                      {copy.legacy}
                    </ToggleGroupItem>
                    <ToggleGroupItem value="new_entrant" className="flex-1">
                      {copy.newEntrant}
                    </ToggleGroupItem>
                  </ToggleGroup>
                  <FieldDescription>{copy.schemeHint}</FieldDescription>
                </Field>
              ) : null}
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
                    <dt className="text-sm text-muted-foreground">{copy.contributoryWage}</dt>
                    <dd data-testid="gosi-wage" className="whitespace-nowrap text-lg font-semibold tabular-nums text-foreground">
                      {formatToolMoney(result.contributoryWage, lang)}
                    </dd>
                  </div>
                  {result.capped ? (
                    <p data-testid="gosi-capped" className="text-sm text-muted-foreground">
                      {copy.cappedNote}
                    </p>
                  ) : null}
                  <Separator />
                  <p className="text-sm font-medium text-foreground">{copy.employeeTitle}</p>
                  {saudi ? row(copy.pension, result.employee.pension, result.rates.pensionEmployee) : null}
                  {saudi ? row(copy.unemployment, result.employee.unemployment, result.rates.unemploymentEmployee) : null}
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-sm text-muted-foreground">{copy.employeeTotal}</dt>
                    <dd data-testid="gosi-employee-total" className="whitespace-nowrap text-lg font-semibold tabular-nums text-primary">
                      {formatToolMoney(result.employee.total, lang)}
                    </dd>
                  </div>
                  <Separator />
                  <p className="text-sm font-medium text-foreground">{copy.employerTitle}</p>
                  {saudi ? row(copy.pension, result.employer.pension, result.rates.pensionEmployer) : null}
                  {saudi ? row(copy.unemployment, result.employer.unemployment, result.rates.unemploymentEmployer) : null}
                  {row(copy.hazards, result.employer.hazards, result.rates.hazardsEmployer)}
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-sm text-muted-foreground">{copy.employerTotal}</dt>
                    <dd data-testid="gosi-employer-total" className="whitespace-nowrap text-lg font-semibold tabular-nums text-primary">
                      {formatToolMoney(result.employer.total, lang)}
                    </dd>
                  </div>
                  <Separator />
                  {row(copy.totalContribution, result.totalContribution)}
                  {row(copy.gross, result.grossSalary)}
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-base font-medium text-foreground">{copy.net}</dt>
                    <dd
                      data-testid="gosi-net"
                      className="font-[family-name:var(--font-qaftr-display)] text-3xl font-bold tabular-nums text-[var(--qaftr-gold-ink)]"
                    >
                      {formatToolMoney(result.netSalary, lang)}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p data-testid="gosi-empty" className="py-8 text-center text-sm text-muted-foreground">
                  {tooLarge ? copy.tooLargeHint : copy.emptyHint}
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
