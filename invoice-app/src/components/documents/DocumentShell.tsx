import { useEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { DownloadIcon } from 'lucide-react'
import type { DocumentLineInput, DocumentParty } from '@zatca/shared'
import { track } from '#/lib/analytics/track'
import { langDir } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'
import { toArabicIndic, todayInSaudi } from '#/lib/sa/format'
import { getDocumentCopy } from '#/lib/documents/copy'
import type { DocumentKind } from '#/lib/documents/copy'
import { createEmptyDocumentLine, loadDocumentDraft, saveDocumentDraft } from '#/lib/documents/draft'
import type { DocumentDrafts, DocumentOutputLang } from '#/lib/documents/draft'
import { downloadBlob, htmlToPdfBlob } from '#/lib/invoice/pdf-render'
import { InvoicePreview, RadioCards, Section, TextField } from '#/components/invoice-kit/FormKit'
import { LineCell, LineRow, LineTable } from '#/components/tools/LineTable'
import { DocumentColumns, FieldRow, ToolActions, ToolForm, ToolIssues, ToolMore } from '#/components/tools/ToolKit'
import { MobileInvoiceActionBar } from '#/components/instant-invoice/MobileInvoiceActionBar'
import { AuthGateDialog } from '#/components/instant-invoice/AuthGateDialog'
import { useSignedIn } from '#/lib/session-state'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Spinner } from '#/components/ui/spinner'

export function defaultOutputLang(lang: MarketingLang): DocumentOutputLang {
  return lang === 'en' ? 'en' : 'ar'
}

/** "1,200.00 SAR" / "١٬٢٠٠٫٠٠ ر.س" for the on-page summary. */
export function formatSar(value: string | number, lang: MarketingLang): string {
  const n = typeof value === 'number' ? value : Number(value)
  const [whole, fraction] = (Number.isFinite(n) ? n : 0).toFixed(2).split('.')
  const grouped = `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`
  return lang === 'ar' ? `${toArabicIndic(grouped)} ر.س` : `${grouped} SAR`
}

export function safeFilePart(value: string) {
  return value.trim().replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
}

/**
 * Draft kept in localStorage. SSR and the first client render use an empty
 * draft without a date so hydration matches; the saved draft loads on mount.
 */
export function useDocumentDraft<TKind extends DocumentKind>(
  kind: TKind,
  create: (today: string) => DocumentDrafts[TKind],
) {
  const [draft, setDraft] = useState<DocumentDrafts[TKind]>(() => create(''))
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    setDraft(loadDocumentDraft(kind) ?? create(todayInSaudi()))
    setHydrated(true)
    // only on mount (lang changes remount the route)
  }, [])

  useEffect(() => {
    if (hydrated) saveDocumentDraft(kind, draft)
  }, [kind, draft, hydrated])

  return [draft, setDraft] as const
}

export type DownloadStatus = 'idle' | 'generating' | 'done' | 'failed'

/** Validate → render HTML → PDF → download, with focusable issue list. */
export function useDocumentDownload() {
  const [status, setStatus] = useState<DownloadStatus>('idle')
  const [showIssues, setShowIssues] = useState(false)
  const alertRef = useRef<HTMLDivElement>(null)

  async function download(opts: {
    valid: boolean
    html: () => string
    filename: string
    /** PDF metadata title (Latin), e.g. "Credit Note CN-0001". */
    title: string
    onSuccess: () => void
  }) {
    if (!opts.valid) {
      setShowIssues(true)
      requestAnimationFrame(() => alertRef.current?.focus())
      return
    }
    setShowIssues(false)
    setStatus('generating')
    try {
      const blob = await htmlToPdfBlob(opts.html(), { title: opts.title })
      downloadBlob(blob, opts.filename)
      setStatus('done')
      opts.onSuccess()
    } catch {
      setStatus('failed')
    }
  }

  function reset() {
    setStatus('idle')
    setShowIssues(false)
  }

  return { status, setStatus, showIssues, alertRef, download, reset }
}

export function PartyFields({
  idPrefix,
  legend,
  nameLabel,
  addressLabel,
  vatLabel,
  vatHint,
  value,
  onChange,
}: {
  idPrefix: string
  legend: string
  nameLabel: string
  addressLabel: string
  vatLabel: string
  vatHint: string
  value: DocumentParty
  onChange: (patch: Partial<DocumentParty>) => void
}) {
  return (
    <Section legend={legend}>
      <FieldRow cols="party">
        <TextField id={`${idPrefix}-name`} label={nameLabel} value={value.name} onChange={(name) => onChange({ name })} />
        <TextField id={`${idPrefix}-vat`} label={vatLabel} hint={vatHint} value={value.vatNumber} onChange={(vatNumber) => onChange({ vatNumber })} ltr inputMode="numeric" />
        <TextField id={`${idPrefix}-address`} label={addressLabel} value={value.address} onChange={(address) => onChange({ address })} multiline />
      </FieldRow>
    </Section>
  )
}

export function LinesEditor({
  idPrefix,
  copy,
  lines,
  onChange,
}: {
  idPrefix: string
  copy: {
    linesTitle: string
    lineLabel: (n: number) => string
    removeLine: (n: number) => string
    addLine: string
    description: string
    qty: string
    unitPrice: string
  }
  lines: DocumentLineInput[]
  onChange: (lines: DocumentLineInput[]) => void
}) {
  const update = (index: number, patch: Partial<DocumentLineInput>) =>
    onChange(lines.map((l, i) => (i === index ? { ...l, ...patch } : l)))
  const cell = 'rtl:text-end tabular-nums'
  return (
    <LineTable
      title={copy.linesTitle}
      columns={[
        { label: copy.description, width: 'minmax(0,1fr)' },
        { label: copy.qty, width: '4.5rem' },
        { label: copy.unitPrice, width: '8rem' },
      ]}
      addLabel={copy.addLine}
      onAdd={lines.length < 50 ? () => onChange([...lines, createEmptyDocumentLine()]) : undefined}
    >
      {lines.map((line, index) => {
        const n = index + 1
        const id = `${idPrefix}-line-${index}`
        return (
          <LineRow
            key={index}
            label={copy.lineLabel(n)}
            removeLabel={copy.removeLine(n)}
            onRemove={lines.length > 1 ? () => onChange(lines.filter((_, i) => i !== index)) : undefined}
          >
            <LineCell id={`${id}-desc`} label={copy.description} wide>
              <Input id={`${id}-desc`} value={line.description} maxLength={200} autoComplete="off" onChange={(e) => update(index, { description: e.target.value })} />
            </LineCell>
            <LineCell id={`${id}-qty`} label={copy.qty}>
              <Input id={`${id}-qty`} dir="ltr" inputMode="decimal" className={cell} value={line.qty} maxLength={200} autoComplete="off" onChange={(e) => update(index, { qty: e.target.value })} />
            </LineCell>
            <LineCell id={`${id}-price`} label={copy.unitPrice}>
              <Input id={`${id}-price`} dir="ltr" inputMode="decimal" className={cell} value={line.unitPrice} maxLength={200} autoComplete="off" onChange={(e) => update(index, { unitPrice: e.target.value })} />
            </LineCell>
          </LineRow>
        )
      })}
    </LineTable>
  )
}

/** Links to the other free document tools and the tax invoice tool. */
const RELATED: Record<DocumentKind, Array<{ to: string; ar: string; en: string }>> = {
  'receipt-voucher': [
    { to: '/tools/fatora', ar: 'إصدار فاتورة ضريبية مجاناً', en: 'Create a free tax invoice' },
    { to: '/tools/quotation', ar: 'إعداد عرض سعر', en: 'Create a quotation' },
  ],
  quotation: [
    { to: '/tools/fatora', ar: 'إصدار فاتورة ضريبية مجاناً', en: 'Create a free tax invoice' },
    { to: '/tools/receipt-voucher', ar: 'إصدار سند قبض', en: 'Create a receipt voucher' },
  ],
  'credit-note': [
    { to: '/tools/fatora', ar: 'إصدار فاتورة ضريبية مجاناً', en: 'Create a free tax invoice' },
    { to: '/tools/vat-calculator', ar: 'حاسبة ضريبة القيمة المضافة', en: 'VAT calculator' },
  ],
  'non-tax-invoice': [
    { to: '/tools/receipt-voucher', ar: 'إصدار سند قبض', en: 'Create a receipt voucher' },
    { to: '/tools/quotation', ar: 'إعداد عرض سعر', en: 'Create a quotation' },
  ],
  'salary-certificate': [
    { to: '/tools/gosi-calculator', ar: 'حاسبة التأمينات والراتب الصافي', en: 'GOSI and net salary calculator' },
    { to: '/tools/end-of-service-calculator', ar: 'حاسبة مكافأة نهاية الخدمة', en: 'End-of-service calculator' },
  ],
}

type ShellProps = {
  lang: MarketingLang
  kind: DocumentKind
  status: DownloadStatus
  issues: string[] | null
  alertRef: RefObject<HTMLDivElement | null>
  form: ReactNode
  outputLang: DocumentOutputLang
  onOutputLangChange: (value: DocumentOutputLang) => void
  /** Breakdown next to the total; leave out when the document has no VAT. */
  totals?: { subtotal: string; vatAmount: string }
  /** Total in words, for vouchers and certificates. */
  amountWords?: { label: string; ar: string; en: string } | { empty: string }
  /** Short notice under the tool (e.g. "not a tax invoice"). */
  notice: ReactNode
  extraActions?: ReactNode
  previewHtml: string
  totalText: string
  totalLabel: string
  onDownload: () => void
  onClear: () => void
}

export function DocumentShell({
  lang,
  kind,
  status,
  issues,
  alertRef,
  form,
  outputLang,
  onOutputLangChange,
  totals,
  amountWords,
  notice,
  extraActions,
  previewHtml,
  totalText,
  totalLabel,
  onDownload,
  onClear,
}: ShellProps) {
  const all = getDocumentCopy(lang)
  const c = all.common
  const page = all[kind]
  const [signupOpen, setSignupOpen] = useState(false)
  const signedIn = useSignedIn()
  const sectionRef = useRef<HTMLElement>(null)
  const summaryRef = useRef<HTMLElement>(null)
  const afterResult = status === 'done'

  // The save box pitches a free account, so a signed-in user does not see it.
  const saveOffer = signedIn ? null : (
    <div
      data-testid="doc-save"
      data-placement={afterResult ? 'after-result' : 'bottom'}
      className={`flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-md border px-4 py-3 text-[0.8125rem] ${
        afterResult ? 'border-primary/30 bg-accent' : 'border-border bg-card'
      }`}
    >
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-semibold text-foreground">{c.saveTitle}</p>
        <p className="text-muted-foreground">{c.saveBody}</p>
      </div>
      <Button
        type="button"
        variant={afterResult ? 'default' : 'outline'}
        size="sm"
        onClick={() => {
          if (afterResult) track('cta_click', { cta: 'sign_up_after_download', cta_location: 'document_result' })
          setSignupOpen(true)
        }}
      >
        {c.signup}
      </Button>
    </div>
  )

  return (
    <section ref={sectionRef} className="qaftr-wrap pb-24 lg:pb-6">
      <DocumentColumns
        form={
          <>
            <h2 className="sr-only">{page.formTitle}</h2>
            <ToolForm>{form}</ToolForm>
          </>
        }
        side={
          <>
            <ToolActions
              ref={summaryRef}
              title={c.summaryTitle}
              total={{ label: totalLabel, value: totalText, testId: 'doc-total' }}
              rows={
                totals
                  ? [
                      { label: c.subtotal, value: formatSar(totals.subtotal, lang), testId: 'doc-subtotal' },
                      { label: c.vat, value: formatSar(totals.vatAmount, lang), testId: 'doc-vat' },
                    ]
                  : []
              }
              actions={
                <>
                  <Button type="button" onClick={onDownload} disabled={status === 'generating'}>
                    {status === 'generating' ? <Spinner aria-hidden /> : <DownloadIcon data-icon="inline-start" aria-hidden />}
                    {status === 'generating' ? c.generating : c.download}
                  </Button>
                  {extraActions}
                  <Button type="button" variant="ghost" onClick={onClear}>
                    {c.clearForm}
                  </Button>
                </>
              }
            >
              {amountWords ? (
                <div data-testid="doc-amount-words" className="text-[0.8125rem]">
                  {'empty' in amountWords ? (
                    <p className="text-muted-foreground">{amountWords.empty}</p>
                  ) : (
                    <>
                      <p className="text-xs text-muted-foreground">{amountWords.label}</p>
                      <p lang="ar" dir="rtl" className="font-medium text-foreground">{amountWords.ar}</p>
                      <p lang="en" dir="ltr" className="font-medium text-foreground">{amountWords.en}</p>
                    </>
                  )}
                </div>
              ) : null}
              {issues && issues.length ? <ToolIssues ref={alertRef} title={c.issuesTitle} messages={issues} /> : null}
              <p role="status" className="min-h-0 text-[0.8125rem] empty:hidden">
                {status === 'done' ? c.downloaded : status === 'failed' ? c.pdfFailed : ''}
              </p>
            </ToolActions>
            {afterResult ? saveOffer : null}
            <RadioCards<DocumentOutputLang>
              dir={langDir(lang)}
              name={`${kind}-output`}
              legend={c.outputLangLabel}
              hideLegend
              options={[
                ['ar', c.outputAr],
                ['en', c.outputEn],
                ['bilingual', c.outputBilingual],
              ]}
              value={outputLang}
              onChange={onOutputLangChange}
            />
          </>
        }
        preview={<InvoicePreview html={previewHtml} title={c.previewFrameTitle} heading={c.previewTitle} />}
      />
      <ToolMore
        lang={lang}
        note={
          <>
            {notice}
            <p>{c.draftNote}</p>
          </>
        }
        linksTitle={c.relatedTitle}
        links={RELATED[kind].map((r) => ({ to: r.to, label: lang === 'ar' ? r.ar : r.en }))}
      >
        {afterResult ? null : saveOffer}
      </ToolMore>
      <MobileInvoiceActionBar
        lang={lang}
        label={c.actionsBarLabel}
        totalLabel={totalLabel}
        totalText={totalText}
        downloadLabel={c.download}
        busy={status === 'generating'}
        downloading={status === 'generating'}
        sectionRef={sectionRef}
        actionsRef={summaryRef}
        onDownload={onDownload}
      />
      <AuthGateDialog
        lang={lang}
        open={signupOpen}
        onClose={() => setSignupOpen(false)}
        onSuccess={() => setSignupOpen(false)}
        initialMode="signup"
        context="general"
      />
    </section>
  )
}
