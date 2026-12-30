import { useMemo, useState } from "react";
import { useTrackToolResult } from "#/lib/analytics/use-track-result";
import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon, CheckIcon, CircleIcon, XIcon } from "lucide-react";
import { analyzeSaudiVatNumber } from "@zatca/shared";
import type { MarketingLang } from "#/lib/marketing/lang";
import { getToolsCopy } from "#/lib/tools/copy";
import { Button } from "#/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "#/components/ui/field";
import { Input } from "#/components/ui/input";
import { ToolColumns, ToolPanel } from "#/components/tools/ToolKit";
import { cn } from "#/lib/utils";

type TrnCheckerToolProps = {
  lang: MarketingLang;
};

function RuleRow({
  ok,
  label,
}: {
  ok: boolean | null;
  label: string;
}) {
  return (
    <li className="flex items-center gap-2 text-sm">
      {ok === null ? (
        <CircleIcon className="size-4 text-muted-foreground/50" />
      ) : ok ? (
        <CheckIcon className="size-4 text-primary" />
      ) : (
        <XIcon className="size-4 text-destructive" />
      )}
      <span className={cn(ok === false && "text-destructive", ok === true && "text-foreground")}>
        {label}
      </span>
    </li>
  );
}

export function TrnCheckerTool({ lang }: TrnCheckerToolProps) {
  const copy = getToolsCopy(lang).trnChecker;
  const [value, setValue] = useState("");

  const analysis = useMemo(() => analyzeSaudiVatNumber(value), [value]);
  const hasInput = value.trim().length > 0;
  const outcome = analysis.valid ? "valid" : "invalid";
  // Keyed on the outcome only: the number itself is never sent.
  useTrackToolResult("trn_checker", hasInput ? outcome : null, { result: outcome });
  const search = lang === "en" ? { lang: "en" as const } : {};

  const lengthOk = hasInput ? analysis.digitCount === 15 : null;
  const startOk = hasInput ? analysis.normalized.startsWith("3") : null;
  const endOk = hasInput ? analysis.normalized.endsWith("3") : null;

  const statusLabel = !hasInput
    ? copy.statusEmpty
    : analysis.valid
      ? copy.statusValid
      : copy.statusInvalid;

  return (
    <section className="qaftr-wrap pb-6">
      <ToolColumns stretch>
        <ToolPanel title={copy.inputLabel} hideTitle>
          <Field>
            <FieldLabel htmlFor="trn-input">{copy.inputLabel}</FieldLabel>
            <Input
              id="trn-input"
              inputMode="numeric"
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              className="font-mono tracking-[0.06em] tabular-nums"
              placeholder={copy.inputPlaceholder}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              maxLength={20}
            />
            <FieldDescription>{copy.inputHint}</FieldDescription>
          </Field>
          {hasInput ? (
            <p className="text-sm text-muted-foreground">
              {copy.normalizedLabel}{" "}
              <bdi dir="ltr" className="font-mono tabular-nums text-foreground">
                {analysis.normalized || "—"}
              </bdi>
            </p>
          ) : null}
        </ToolPanel>

        <ToolPanel title={copy.rulesTitle} hideTitle result>
          <p
            role="status"
            className={cn(
              "text-lg font-semibold",
              !hasInput ? "text-muted-foreground" : analysis.valid ? "text-primary" : "text-destructive",
            )}
          >
            {statusLabel}
          </p>
          <ul className="flex flex-col gap-1.5">
            <RuleRow ok={lengthOk} label={copy.rules.length} />
            <RuleRow ok={startOk} label={copy.rules.start} />
            <RuleRow ok={endOk} label={copy.rules.end} />
          </ul>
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
