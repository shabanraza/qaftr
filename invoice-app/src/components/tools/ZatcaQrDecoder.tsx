import { useId, useMemo, useRef, useState } from 'react'
import { AlertTriangleIcon, CheckCircle2Icon, ImageUpIcon, XCircleIcon } from 'lucide-react'
import { decodeZatcaQrPayload, encodeZatcaQr } from '@zatca/shared'
import type { DecodedZatcaQr } from '@zatca/shared'
import { useTrackToolResult } from '#/lib/analytics/use-track-result'
import type { MarketingLang } from '#/lib/marketing/lang'
import { getQrCopy } from '#/lib/sa/qr-copy'
import { decodeQrFromImage } from '#/lib/sa/qr-image'
import { toArabicIndic } from '#/lib/sa/format'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { Spinner } from '#/components/ui/spinner'
import { Textarea } from '#/components/ui/textarea'
import { ToolColumns, ToolMore, ToolPanel } from '#/components/tools/ToolKit'
import { cn } from '#/lib/utils'

const SAMPLE = encodeZatcaQr({
  sellerName: 'مؤسسة قافتر التجارية',
  vatNumber: '300000000000003',
  timestamp: '2026-11-13T10:30:00Z',
  invoiceTotal: '1150.00',
  vatTotal: '150.00',
})

function money(value: string, lang: MarketingLang): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return value
  const [whole, fraction] = n.toFixed(2).split('.')
  const grouped = `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`
  return lang === 'ar' ? `${toArabicIndic(grouped)} ر.س` : `SAR ${grouped}`
}

function Row({ label, children, testId }: { label: string; children: React.ReactNode; testId?: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-border py-1.5 last:border-0 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-all text-sm font-medium text-foreground sm:text-end" data-testid={testId}>
        {children}
      </dd>
    </div>
  )
}

export function ZatcaQrDecoder({ lang }: { lang: MarketingLang }) {
  const copy = getQrCopy(lang)
  const inputId = useId()
  const fileId = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState('')
  const [reading, setReading] = useState(false)
  const [imageError, setImageError] = useState(false)

  const result = useMemo(() => (value.trim() ? decodeZatcaQrPayload(value) : null), [value])
  const errors = result?.ok ? result.qr.issues.filter((i) => i.severity === 'error').length : 0
  const resultKey = !result ? null : result.ok ? `phase${result.qr.phase}_${errors ? 'issues' : 'ok'}` : 'invalid'
  // Keyed on the outcome only: the invoice data itself is never sent.
  useTrackToolResult('zatca_qr_decoder', resultKey, resultKey ? { result: resultKey } : undefined)

  const setPayload = (text: string) => {
    setImageError(false)
    setValue(text)
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    setReading(true)
    setImageError(false)
    try {
      const text = await decodeQrFromImage(file)
      if (text) setValue(text)
      else setImageError(true)
    } catch {
      setImageError(true)
    } finally {
      setReading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <section className="qaftr-wrap pb-6">
      <ToolColumns stretch={!result}>
        <ToolPanel title={copy.inputLabel} hideTitle>
          <Field>
            <FieldLabel htmlFor={inputId}>{copy.inputLabel}</FieldLabel>
            <Textarea
              id={inputId}
              dir="ltr"
              rows={5}
              autoComplete="off"
              spellCheck={false}
              className="field-sizing-fixed min-h-28 font-mono text-xs break-all"
              placeholder="AR..."
              value={value}
              onChange={(e) => setPayload(e.target.value)}
            />
            <FieldDescription>{copy.inputHint}</FieldDescription>
          </Field>
          <div className="relative flex flex-wrap gap-2">
            <Input
              ref={fileRef}
              id={fileId}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label={copy.upload}
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
            <Button type="button" variant="default" onClick={() => fileRef.current?.click()} disabled={reading}>
              {reading ? <Spinner aria-hidden /> : <ImageUpIcon data-icon="inline-start" aria-hidden />}
              {reading ? copy.reading : copy.upload}
            </Button>
            <Button type="button" variant="outline" onClick={() => setPayload(SAMPLE)}>
              {copy.sample}
            </Button>
            {value ? (
              <Button type="button" variant="ghost" onClick={() => setPayload('')}>
                {copy.clear}
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {copy.uploadHint} {copy.privacyNote}
          </p>
          {imageError ? (
            <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {copy.noQrInImage}
            </p>
          ) : null}
        </ToolPanel>

        <ToolPanel
          title={copy.resultTitle}
          result
          live={
            !result ? (
              <p className="text-sm text-muted-foreground">{copy.errors.EMPTY}</p>
            ) : result.ok ? (
              <DecodedStatus qr={result.qr} lang={lang} errors={errors} />
            ) : null
          }
        >
          {!result ? null : !result.ok ? (
            <p role="alert" className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              <XCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              {copy.errors[result.error]}
            </p>
          ) : (
            <DecodedResult qr={result.qr} lang={lang} />
          )}
        </ToolPanel>
      </ToolColumns>
      <ToolMore
        lang={lang}
        note={copy.formatOnlyNote}
        linksTitle={copy.ctaTitle}
        links={[{ to: '/tools/fatora', label: copy.ctaLink }]}
      />
    </section>
  )
}

function DecodedStatus({ qr, lang, errors }: { qr: DecodedZatcaQr; lang: MarketingLang; errors: number }) {
  const copy = getQrCopy(lang)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span
        data-testid="qr-status"
        className={cn(
          'inline-flex items-center gap-1.5 text-sm font-semibold',
          errors ? 'text-destructive' : 'text-primary',
        )}
      >
        {errors ? <XCircleIcon className="size-4" aria-hidden /> : <CheckCircle2Icon className="size-4" aria-hidden />}
        {errors ? copy.statusIssues(errors) : copy.statusOk}
      </span>
      <Badge variant="outline" data-testid="qr-phase">
        {qr.phase === 2 ? copy.phase2 : copy.phase1}
      </Badge>
    </div>
  )
}

function DecodedResult({ qr, lang }: { qr: DecodedZatcaQr; lang: MarketingLang }) {
  const copy = getQrCopy(lang)
  const f = copy.fields
  const ltr = (v: string) => <span dir="ltr">{v || '—'}</span>
  const tags = qr.tags.join(', ')
  return (
    <>
      <p className="text-xs text-muted-foreground">{qr.phase === 2 ? copy.phase2Note : copy.phase1Note}</p>

      {qr.issues.length ? (
        <div>
          <p className="text-sm font-semibold text-foreground">{copy.issuesTitle}</p>
          <ul data-testid="qr-issues" className="mt-2 flex flex-col gap-2">
            {qr.issues.map((issue) => (
              <li
                key={issue.code}
                className={cn(
                  'flex gap-2 text-sm',
                  issue.severity === 'error' ? 'text-destructive' : 'text-[var(--qaftr-gold-ink)]',
                )}
              >
                {issue.severity === 'error' ? (
                  <XCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                ) : (
                  <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-label={copy.warning} />
                )}
                <span>{copy.issues[issue.code]}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <dl>
        <Row label={f.sellerName}>
          <span dir="auto">{qr.sellerName || '—'}</span>
        </Row>
        <Row label={f.vatNumber}>{ltr(qr.vatNumber)}</Row>
        <Row label={f.timestamp}>{ltr(qr.timestamp)}</Row>
        <Row label={f.total} testId="qr-total">
          <span dir="ltr">{qr.total ? money(qr.total, lang) : '—'}</span>
        </Row>
        <Row label={f.vatTotal}>
          <span dir="ltr">{qr.vatTotal ? money(qr.vatTotal, lang) : '—'}</span>
        </Row>
        {qr.invoiceHash !== undefined ? <Row label={f.invoiceHash}>{ltr(qr.invoiceHash)}</Row> : null}
        {qr.signature !== undefined ? (
          <Row label={f.signature}>{ltr(qr.signature.length > 48 ? `${qr.signature.slice(0, 48)}…` : qr.signature)}</Row>
        ) : null}
        {qr.publicKeyBytes !== undefined ? <Row label={f.publicKey}>{f.bytes(qr.publicKeyBytes)}</Row> : null}
        {qr.certificateSignatureBytes !== undefined ? (
          <Row label={f.certificateSignature}>{f.bytes(qr.certificateSignatureBytes)}</Row>
        ) : null}
        <Row label={f.tags}>{ltr(lang === 'ar' ? toArabicIndic(tags) : tags)}</Row>
      </dl>
    </>
  )
}
