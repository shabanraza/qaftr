import { useMemo, useState } from "react";
import { MAX_GOSI_AMOUNT, calculateGosi, parseLocaleDecimal } from "@zatca/shared";
import type { GosiNationality, GosiScheme } from "@zatca/shared";
import { langDir } from "#/lib/marketing/lang";
import type { MarketingLang } from "#/lib/marketing/lang";
import { useTrackToolResult } from "#/lib/analytics/use-track-result";
import { todayInSaudi } from "#/lib/sa/format";
import { formatToolMoney } from "#/lib/tools/copy";
import { formatRate, getEmployerToolsCopy } from "#/lib/tools/employer-copy";
import { Field, FieldDescription, FieldLabel } from "#/components/ui/field";
import { Input } from "#/components/ui/input";
import { EmployerToolMore, FieldRow, ResultEmpty, ResultRow, ResultTotal, ToolColumns, ToolPanel } from "#/components/tools/ToolKit";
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

  const saudi = nationality === "saudi";

  const row = (label: string, value: string, rateBp?: number) => (
    <ResultRow
      label={
        <>
          {label}
          {rateBp === undefined ? null : <span className="ms-2 tabular-nums">{formatRate(rateBp, lang)}</span>}
        </>
      }
    >
      {formatToolMoney(value, lang)}
    </ResultRow>
  );

  return (
    <section className="qaftr-wrap pb-6">
      <ToolColumns stretch>
        <ToolPanel title={copy.cardTitle} hideTitle className="gap-4">
          <FieldRow cols={2}>
            <Field className="min-w-0">
              <FieldLabel htmlFor="gosi-basic">{copy.basicLabel}</FieldLabel>
              <Input
                id="gosi-basic"
                inputMode="decimal"
                dir="ltr"
                className="tabular-nums"
                placeholder={copy.amountPlaceholder}
                value={basic}
                onChange={(e) => setBasic(e.target.value)}
              />
            </Field>
            <Field className="min-w-0">
              <FieldLabel htmlFor="gosi-housing">{copy.housingLabel}</FieldLabel>
              <Input
                id="gosi-housing"
                inputMode="decimal"
                dir="ltr"
                className="tabular-nums"
                value={housing}
                onChange={(e) => setHousing(e.target.value)}
              />
            </Field>
          </FieldRow>
          <Field>
            <FieldLabel htmlFor="gosi-other">{copy.otherLabel}</FieldLabel>
            <Input
              id="gosi-other"
              inputMode="decimal"
              dir="ltr"
              className="tabular-nums"
              value={other}
              onChange={(e) => setOther(e.target.value)}
            />
            <FieldDescription>{copy.otherHint}</FieldDescription>
          </Field>
          <Field>
            <FieldLabel>{copy.nationalityLabel}</FieldLabel>
            <ToggleGroup
              dir={langDir(lang)}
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
                dir={langDir(lang)}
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
        </ToolPanel>

        <ToolPanel
          title={copy.resultsTitle}
          result
          live={
            result ? (
              <ResultTotal label={copy.net} testId="gosi-net">
                {formatToolMoney(result.netSalary, lang)}
              </ResultTotal>
            ) : (
              <ResultEmpty testId="gosi-empty">{tooLarge ? copy.tooLargeHint : copy.emptyHint}</ResultEmpty>
            )
          }
        >
          {result ? (
            <>
              <dl className="flex flex-col gap-1.5">
                {row(copy.gross, result.grossSalary)}
                <ResultRow label={copy.contributoryWage} testId="gosi-wage">
                  {formatToolMoney(result.contributoryWage, lang)}
                </ResultRow>
              </dl>
              {result.capped ? (
                <p data-testid="gosi-capped" className="text-xs text-muted-foreground">
                  {copy.cappedNote}
                </p>
              ) : null}
              <dl className="flex flex-col gap-1.5 border-t border-border pt-2.5">
                <ResultRow label={copy.employeeTotal} testId="gosi-employee-total" strong>
                  {formatToolMoney(result.employee.total, lang)}
                </ResultRow>
                {saudi ? row(copy.pension, result.employee.pension, result.rates.pensionEmployee) : null}
                {saudi ? row(copy.unemployment, result.employee.unemployment, result.rates.unemploymentEmployee) : null}
              </dl>
              <dl className="flex flex-col gap-1.5 border-t border-border pt-2.5">
                <ResultRow label={copy.employerTotal} testId="gosi-employer-total" strong>
                  {formatToolMoney(result.employer.total, lang)}
                </ResultRow>
                {saudi ? row(copy.pension, result.employer.pension, result.rates.pensionEmployer) : null}
                {saudi ? row(copy.unemployment, result.employer.unemployment, result.rates.unemploymentEmployer) : null}
                {row(copy.hazards, result.employer.hazards, result.rates.hazardsEmployer)}
              </dl>
              <dl className="border-t border-border pt-2.5">{row(copy.totalContribution, result.totalContribution)}</dl>
            </>
          ) : null}
        </ToolPanel>
      </ToolColumns>
      <EmployerToolMore lang={lang} copy={copy} />
    </section>
  );
}
