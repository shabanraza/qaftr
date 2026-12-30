import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon } from "lucide-react";
import { MAX_VAT_AMOUNT, calculateVat, parseLocaleDecimal } from "@zatca/shared";
import type { VatCalculationMode } from "@zatca/shared";
import { langDir } from "#/lib/marketing/lang";
import type { MarketingLang } from "#/lib/marketing/lang";
import { useTrackToolResult } from "#/lib/analytics/use-track-result";
import { formatToolMoney, getToolsCopy } from "#/lib/tools/copy";
import { Button } from "#/components/ui/button";
import { Field, FieldLabel } from "#/components/ui/field";
import { Input } from "#/components/ui/input";
import { ResultEmpty, ResultRow, ResultTotal, ToolColumns, ToolPanel } from "#/components/tools/ToolKit";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";

type VatCalculatorToolProps = {
  lang: MarketingLang;
};

export function VatCalculatorTool({ lang }: VatCalculatorToolProps) {
  const copy = getToolsCopy(lang).vatCalculator;
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<VatCalculationMode>("exclusive");

  const parsedAmount = parseLocaleDecimal(amount);
  const tooLarge = parsedAmount > MAX_VAT_AMOUNT;
  const result = useMemo(() => {
    if (!amount.trim() || Number.isNaN(parsedAmount)) return null;
    return calculateVat(parsedAmount, mode);
  }, [amount, mode, parsedAmount]);

  useTrackToolResult("vat_calculator", result ? `${mode}:${amount.trim()}` : null, { result: mode });

  const search = lang === "en" ? { lang: "en" as const } : {};

  return (
    <section className="qaftr-wrap pb-6">
      <ToolColumns stretch>
        <ToolPanel
          title={copy.modeLabel}
          hideTitle
          tag={<span className="text-xs font-medium text-muted-foreground">{copy.rateChip}</span>}
          className="gap-4"
        >
          <Field>
            <FieldLabel htmlFor="vat-amount">{copy.amountLabel}</FieldLabel>
            <Input
              id="vat-amount"
              inputMode="decimal"
              dir="ltr"
              className="tabular-nums"
              placeholder={copy.amountPlaceholder}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel>{copy.modeLabel}</FieldLabel>
            <ToggleGroup
              dir={langDir(lang)}
              type="single"
              variant="outline"
              value={mode}
              onValueChange={(value) => {
                if (value === "exclusive" || value === "inclusive") setMode(value);
              }}
              className="w-full"
            >
              <ToggleGroupItem value="exclusive" className="flex-1">
                {copy.modeExclusive}
              </ToggleGroupItem>
              <ToggleGroupItem value="inclusive" className="flex-1">
                {copy.modeInclusive}
              </ToggleGroupItem>
            </ToggleGroup>
          </Field>
        </ToolPanel>

        <ToolPanel
          title={copy.resultsTitle}
          result
          live={
            result ? (
              <ResultTotal label={copy.total}>{formatToolMoney(result.total, lang)}</ResultTotal>
            ) : (
              <ResultEmpty testId={tooLarge ? "vat-too-large" : "vat-empty"}>
                {tooLarge ? copy.tooLargeHint : copy.emptyHint}
              </ResultEmpty>
            )
          }
        >
          {result ? (
            <dl className="flex flex-col gap-2">
              <ResultRow label={copy.subtotal}>{formatToolMoney(result.subtotal, lang)}</ResultRow>
              <ResultRow label={copy.vat}>{formatToolMoney(result.vatAmount, lang)}</ResultRow>
            </dl>
          ) : null}
          <Button asChild className="mt-auto self-start">
            <Link to="/tools/fatora" search={search} hash="invoice-tool">
              {copy.createInvoice}
              <ArrowUpRightIcon data-icon="inline-end" className="rtl:-scale-x-100" aria-hidden />
            </Link>
          </Button>
        </ToolPanel>
      </ToolColumns>
    </section>
  );
}
