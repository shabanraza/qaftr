import { useMemo, useState } from 'react'
import { useTrackToolResult } from '#/lib/analytics/use-track-result'
import { Link } from '@tanstack/react-router'
import { ArrowUpRightIcon } from 'lucide-react'
import { MAX_VAT_AMOUNT, UAE_VAT_RATE, calculateVat } from '@zatca/shared'
import type { VatCalculationMode } from '@zatca/shared'
import { langDir } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'
import { getAeCopy } from '#/lib/ae/copy'
import { formatAed, langSearch, parseAmountInput } from '#/lib/ae/format'
import { Button } from '#/components/ui/button'
import { Field, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { ResultEmpty, ResultRow, ResultTotal, ToolColumns, ToolMore, ToolPanel } from '#/components/tools/ToolKit'
import { ToggleGroup, ToggleGroupItem } from '#/components/ui/toggle-group'

type UaeVatCalculatorToolProps = {
  lang: MarketingLang
}

export function UaeVatCalculatorTool({ lang }: UaeVatCalculatorToolProps) {
  const copy = getAeCopy(lang).vat
  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState<VatCalculationMode>('exclusive')
  const search = langSearch(lang)

  const parsed = parseAmountInput(amount)
  const tooLarge = parsed > MAX_VAT_AMOUNT
  const result = useMemo(() => {
    if (!amount.trim()) return null
    return calculateVat(parsed, mode, UAE_VAT_RATE)
  }, [amount, parsed, mode])
  useTrackToolResult('uae_vat_calculator', result ? `${mode}:${amount.trim()}` : null, { result: mode })

  return (
    <section className="qaftr-wrap pb-6">
      <ToolColumns stretch>
        <ToolPanel
          title={copy.cardTitle}
          hideTitle
          tag={<span className="text-xs font-medium text-muted-foreground">{copy.badge}</span>}
          className="gap-4"
        >
          <Field>
            <FieldLabel htmlFor="uae-vat-amount">{copy.amountLabel}</FieldLabel>
            <Input
              id="uae-vat-amount"
              inputMode="decimal"
              dir="ltr"
              autoComplete="off"
              className="tabular-nums"
              placeholder={copy.amountPlaceholder}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              maxLength={20}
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
                if (value === 'exclusive' || value === 'inclusive') setMode(value)
              }}
              className="w-full"
              aria-label={copy.modeLabel}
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
              <ResultTotal label={copy.total} testId="vat-total" ltr>
                {formatAed(result.total, lang)}
              </ResultTotal>
            ) : (
              <ResultEmpty testId={tooLarge ? 'vat-too-large' : 'vat-empty'}>
                {tooLarge ? copy.tooLargeHint : copy.emptyHint}
              </ResultEmpty>
            )
          }
        >
          {result ? (
            <dl className="flex flex-col gap-2">
              <ResultRow label={copy.subtotal} testId="vat-subtotal" ltr>
                {formatAed(result.subtotal, lang)}
              </ResultRow>
              <ResultRow label={copy.vat} testId="vat-amount" ltr>
                {formatAed(result.vatAmount, lang)}
              </ResultRow>
            </dl>
          ) : null}
          <Button asChild className="mt-auto self-start">
            <Link to="/ae/tools/invoice-generator" search={search}>
              {copy.createInvoice}
              <ArrowUpRightIcon data-icon="inline-end" className="rtl:-scale-x-100" aria-hidden />
            </Link>
          </Button>
        </ToolPanel>
      </ToolColumns>
      <ToolMore lang={lang} note={`${copy.rateNote} ${copy.invoiceNote}`} />
    </section>
  )
}
