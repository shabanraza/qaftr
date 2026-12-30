import { useMemo, useState } from "react";
import {
  END_OF_SERVICE_REASONS,
  MAX_END_OF_SERVICE_WAGE,
  calculateEndOfService,
  parseLocaleDecimal,
  servicePeriodBetween,
} from "@zatca/shared";
import type { EndOfServiceReason, ServicePeriod } from "@zatca/shared";
import { langDir } from "#/lib/marketing/lang";
import type { MarketingLang } from "#/lib/marketing/lang";
import { useTrackToolResult } from "#/lib/analytics/use-track-result";
import { formatToolMoney } from "#/lib/tools/copy";
import { getEmployerToolsCopy } from "#/lib/tools/employer-copy";
import { Field, FieldDescription, FieldLabel } from "#/components/ui/field";
import { Input } from "#/components/ui/input";
import { NativeSelect, NativeSelectOption } from "#/components/ui/native-select";
import { EmployerToolMore, FieldRow, ResultEmpty, ResultRow, ResultTotal, ToolColumns, ToolPanel } from "#/components/tools/ToolKit";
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

  const note = result ? (reason === "resignation" ? copy.notes.resignation[result.share] : copy.notes[reason]) : "";
  const emptyText = tooLarge ? copy.tooLargeHint : datesInvalid ? copy.invalidDatesHint : copy.emptyHint;

  return (
    <section className="qaftr-wrap pb-6">
      <ToolColumns stretch>
        <ToolPanel title={copy.cardTitle} hideTitle className="gap-4">
          <Field>
            <FieldLabel htmlFor="eos-wage">{copy.wageLabel}</FieldLabel>
            <Input
              id="eos-wage"
              inputMode="decimal"
              dir="ltr"
              className="tabular-nums"
              placeholder={copy.amountPlaceholder}
              value={wage}
              onChange={(e) => setWage(e.target.value)}
            />
            <FieldDescription>{copy.wageHint}</FieldDescription>
          </Field>

          <Field>
            <FieldLabel>{copy.periodModeLabel}</FieldLabel>
            <ToggleGroup
              dir={langDir(lang)}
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
            <FieldRow cols={2} pairs>
              <Field className="min-w-0">
                <FieldLabel htmlFor="eos-start">{copy.startLabel}</FieldLabel>
                <Input id="eos-start" type="date" dir="ltr" value={start} onChange={(e) => setStart(e.target.value)} />
              </Field>
              <Field className="min-w-0">
                <FieldLabel htmlFor="eos-end">{copy.endLabel}</FieldLabel>
                <Input id="eos-end" type="date" dir="ltr" value={end} onChange={(e) => setEnd(e.target.value)} />
              </Field>
            </FieldRow>
          ) : (
            <div className="grid grid-cols-3 gap-3">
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
        </ToolPanel>

        <ToolPanel
          title={copy.resultsTitle}
          result
          live={
            result ? (
              <ResultTotal label={copy.payable} testId="eos-payable">
                {formatToolMoney(result.payable, lang)}
              </ResultTotal>
            ) : (
              <ResultEmpty testId="eos-empty">{emptyText}</ResultEmpty>
            )
          }
        >
          {result ? (
            <>
              <dl className="flex flex-col gap-2">
                <ResultRow label={copy.period} testId="eos-period">
                  {copy.formatPeriod(result.service)}
                </ResultRow>
                <ResultRow label={copy.firstFive}>{formatToolMoney(result.firstFiveYearsAward, lang)}</ResultRow>
                <ResultRow label={copy.later}>{formatToolMoney(result.laterYearsAward, lang)}</ResultRow>
                <ResultRow label={copy.fullAward} testId="eos-full">
                  {formatToolMoney(result.fullAward, lang)}
                </ResultRow>
                <ResultRow label={copy.shareLabel}>{copy.shares[result.share]}</ResultRow>
              </dl>
              <p data-testid="eos-note" className="border-t border-border pt-2.5 text-sm text-foreground">
                {note}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">{copy.methodNote}</p>
            </>
          ) : null}
        </ToolPanel>
      </ToolColumns>
      <EmployerToolMore lang={lang} copy={copy} />
    </section>
  );
}
