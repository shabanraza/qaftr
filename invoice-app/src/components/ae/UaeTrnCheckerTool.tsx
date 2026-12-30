import { useMemo, useState } from 'react'
import { useTrackToolResult } from '#/lib/analytics/use-track-result'
import {
  CheckIcon,
  CircleIcon,
  ExternalLinkIcon,
  XIcon,
} from 'lucide-react'
import { UAE_TRN_PREFIX, analyzeUaeTrn } from '@zatca/shared'
import type { MarketingLang } from '#/lib/marketing/lang'
import { getAeCopy } from '#/lib/ae/copy'
import { AE_PAGE_PATHS } from '#/lib/ae/pages'
import { Field, FieldDescription, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { ToolColumns, ToolMore, ToolPanel, toolLink } from '#/components/tools/ToolKit'
import { cn } from '#/lib/utils'

export const FTA_WEBSITE_URL = 'https://tax.gov.ae/'

function RuleRow({
  ok,
  label,
  testId,
}: {
  ok: boolean | null
  label: string
  testId: string
}) {
  return (
    <li
      className="flex items-center gap-2 text-sm"
      data-testid={testId}
      data-ok={String(ok)}
    >
      {ok === null ? (
        <CircleIcon className="size-4 text-muted-foreground/50" aria-hidden />
      ) : ok ? (
        <CheckIcon className="size-4 text-primary" aria-hidden />
      ) : (
        <XIcon className="size-4 text-destructive" aria-hidden />
      )}
      <span
        className={cn(
          ok === false && 'text-destructive',
          ok === true && 'text-foreground',
        )}
      >
        {label}
      </span>
    </li>
  )
}

type UaeTrnCheckerToolProps = {
  lang: MarketingLang
}

export function UaeTrnCheckerTool({ lang }: UaeTrnCheckerToolProps) {
  const copy = getAeCopy(lang).trn
  const [value, setValue] = useState('')
  const analysis = useMemo(() => analyzeUaeTrn(value), [value])
  const hasInput = analysis.normalized.length > 0
  const outcome = analysis.valid ? 'valid' : 'invalid'
  // Keyed on the outcome only: the TRN itself is never sent.
  useTrackToolResult('uae_trn_checker', hasInput ? outcome : null, { result: outcome })

  const charsOk = hasInput
    ? !analysis.issues.includes('INVALID_CHARACTERS')
    : null
  const lengthOk = hasInput ? !analysis.issues.includes('INVALID_LENGTH') : null
  const prefixOk = hasInput
    ? analysis.normalized.startsWith(UAE_TRN_PREFIX)
    : null

  const statusLabel = !hasInput
    ? copy.statusEmpty
    : analysis.valid
      ? copy.statusValid
      : copy.statusInvalid

  return (
    <section className="qaftr-wrap pb-6">
      <ToolColumns stretch>
        <ToolPanel title={copy.inputLabel} hideTitle>
          <Field>
            <FieldLabel htmlFor="uae-trn-input">{copy.inputLabel}</FieldLabel>
            <Input
              id="uae-trn-input"
              inputMode="numeric"
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              className="font-mono tracking-[0.06em] tabular-nums"
              placeholder={copy.inputPlaceholder}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              aria-describedby="uae-trn-status"
            />
            <FieldDescription>{copy.inputHint}</FieldDescription>
          </Field>
          {hasInput ? (
            <p className="text-sm text-muted-foreground">
              {copy.normalizedLabel}{' '}
              <bdi
                dir="ltr"
                data-testid="trn-normalized"
                className="break-all font-mono tabular-nums text-foreground"
              >
                {analysis.normalized}
              </bdi>
              {' · '}
              <span data-testid="trn-digit-count" className="whitespace-nowrap">
                {copy.digitCount}: {analysis.digitCount}
              </span>
            </p>
          ) : null}
        </ToolPanel>

        <ToolPanel title={copy.rulesTitle} hideTitle result>
          <p
            id="uae-trn-status"
            data-testid="trn-status"
            role="status"
            className={cn(
              'text-lg font-semibold',
              !hasInput
                ? 'text-muted-foreground'
                : analysis.valid
                  ? 'text-primary'
                  : 'text-destructive',
            )}
          >
            {statusLabel}
          </p>
          <ul className="flex flex-col gap-1.5">
            <RuleRow ok={charsOk} label={copy.rules.characters} testId="rule-characters" />
            <RuleRow ok={lengthOk} label={copy.rules.length} testId="rule-length" />
            <RuleRow ok={prefixOk} label={copy.rules.prefix} testId="rule-prefix" />
          </ul>
        </ToolPanel>
      </ToolColumns>
      <ToolMore
        lang={lang}
        note={
          <>
            <span className="font-medium text-foreground">{copy.formatOnlyTitle}.</span> {copy.formatOnlyBody}{' '}
            <a
              href={FTA_WEBSITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(toolLink, 'inline-flex items-center gap-1')}
            >
              {copy.ftaLink}
              <ExternalLinkIcon className="size-3.5" aria-hidden />
            </a>
          </>
        }
        links={[
          { to: AE_PAGE_PATHS['vat-calculator'], label: copy.nextVat },
          { to: AE_PAGE_PATHS['e-invoicing-readiness'], label: copy.nextReadiness },
        ]}
      />
    </section>
  )
}
