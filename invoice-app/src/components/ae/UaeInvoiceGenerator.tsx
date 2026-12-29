import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { track } from '#/lib/analytics/track'
import { DownloadIcon, FilePlusIcon } from 'lucide-react'
import {
  buildUaeInvoiceTotals,
  getUaeInvoiceWarnings,
  nextUaeInvoiceNumber,
  validateUaeTaxInvoice,
} from '@zatca/shared'
import type {
  UaeInvoiceIssue,
  UaeInvoiceOutputLang,
  UaeInvoiceType,
  UaeVatCategory,
} from '@zatca/shared'
import { langDir } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'
import { formatAed, todayInUae } from '#/lib/ae/format'
import { getAeInvoiceCopy } from '#/lib/ae/invoice-copy'
import type { AeInvoiceCopy } from '#/lib/ae/invoice-copy'
import {
  createEmptyLine,
  createEmptyUaeDraft,
  loadUaeDraft,
  saveUaeDraft,
  toUaeTaxInvoiceInput,
} from '#/lib/ae/invoice-draft'
import type { UaeInvoiceDraft, UaeInvoiceDraftLine } from '#/lib/ae/invoice-draft'
import { buildUaeInvoiceHtml } from '#/lib/ae/invoice-html'
import { downloadBlob, htmlToPdfBlob } from '#/lib/invoice/pdf-render'
import { MobileInvoiceActionBar } from '#/components/instant-invoice/MobileInvoiceActionBar'
import { Button } from '#/components/ui/button'
import { Checkbox } from '#/components/ui/checkbox'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { NativeSelect, NativeSelectOption } from '#/components/ui/native-select'
import { Spinner } from '#/components/ui/spinner'
import { LineCell, LineRow, LineTable } from '#/components/tools/LineTable'
import { DocumentColumns, FieldRow, ToolActions, ToolForm, ToolIssues, ToolMore } from '#/components/tools/ToolKit'
import { InvoicePreview, RadioCards, Section, TextField } from '#/components/invoice-kit/FormKit'

type UaeInvoiceGeneratorProps = { lang: MarketingLang }

function defaultOutput(lang: MarketingLang): UaeInvoiceOutputLang {
  return lang === 'en' ? 'en' : 'ar'
}

function issueMessage(copy: AeInvoiceCopy, issue: UaeInvoiceIssue) {
  const message = copy.issues[issue.code]
  return issue.line === undefined ? message : copy.lineIssue(issue.line + 1, message)
}

function safeFilePart(value: string) {
  return value.trim().replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
}

export function UaeInvoiceGenerator({ lang }: UaeInvoiceGeneratorProps) {
  const copy = getAeInvoiceCopy(lang)
  // SSR and the first client render use the same empty draft (no date, no
  // storage) so hydration matches; the saved draft is applied after mount.
  const [draft, setDraft] = useState<UaeInvoiceDraft>(() =>
    createEmptyUaeDraft('', defaultOutput(lang)),
  )
  const [hydrated, setHydrated] = useState(false)
  const [showIssues, setShowIssues] = useState(false)
  const [status, setStatus] = useState<'idle' | 'generating' | 'done' | 'failed'>('idle')
  const alertRef = useRef<HTMLDivElement>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const summaryRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const saved = loadUaeDraft()
    setDraft(saved ?? createEmptyUaeDraft(todayInUae(), defaultOutput(lang)))
    setHydrated(true)
    // only on mount (lang changes remount the route)
  }, [])

  useEffect(() => {
    if (hydrated) saveUaeDraft(draft)
  }, [draft, hydrated])

  const totals = useMemo(() => buildUaeInvoiceTotals(draft.lines), [draft.lines])
  const validation = useMemo(() => validateUaeTaxInvoice(toUaeTaxInvoiceInput(draft)), [draft])
  const supplyDateAfterIssue = getUaeInvoiceWarnings(draft).includes('SUPPLY_DATE_AFTER_ISSUE')
  const previewDraft = useDeferredValue(draft)
  const previewHtml = useMemo(() => buildUaeInvoiceHtml(previewDraft), [previewDraft])

  const update = (patch: Partial<UaeInvoiceDraft>) => {
    setStatus('idle')
    setDraft((d) => ({ ...d, ...patch }))
  }
  const updateSupplier = (patch: Partial<UaeInvoiceDraft['supplier']>) =>
    setDraft((d) => ({ ...d, supplier: { ...d.supplier, ...patch } }))
  const updateRecipient = (patch: Partial<UaeInvoiceDraft['recipient']>) =>
    setDraft((d) => ({ ...d, recipient: { ...d.recipient, ...patch } }))
  const updateLine = (index: number, patch: Partial<UaeInvoiceDraftLine>) =>
    setDraft((d) => ({
      ...d,
      lines: d.lines.map((l, i) => (i === index ? { ...l, ...patch } : l)),
    }))

  async function handleDownload() {
    if (!validation.valid) {
      setShowIssues(true)
      requestAnimationFrame(() => alertRef.current?.focus())
      return
    }
    setShowIssues(false)
    setStatus('generating')
    try {
      const blob = await htmlToPdfBlob(buildUaeInvoiceHtml(draft, { forPdf: true }))
      const name = safeFilePart(draft.invoiceNumber) || draft.issueDate
      downloadBlob(blob, `qaftr-tax-invoice-${name}.pdf`)
      setStatus('done')
      track('invoice_pdf_download', {
        tool: 'uae_invoice_generator',
        invoice_type: draft.type === 'full' ? 'full' : 'simplified',
        line_count: draft.lines.length,
        currency: 'AED',
      })
    } catch {
      setStatus('failed')
    }
  }

  function startNextInvoice() {
    setShowIssues(false)
    setStatus('idle')
    setDraft((d) => ({
      ...createEmptyUaeDraft(todayInUae(), d.outputLang),
      type: d.type,
      supplier: d.supplier,
      invoiceNumber: nextUaeInvoiceNumber(d.invoiceNumber),
    }))
  }

  function clearForm() {
    setShowIssues(false)
    setStatus('idle')
    setDraft((d) => createEmptyUaeDraft(todayInUae(), d.outputLang))
  }

  const full = draft.type === 'full'
  const recipientTrn = draft.recipient.vatRegistered || draft.recipient.trn !== ''

  const form = (
    <ToolForm>
      <Section legend={copy.settingsTitle} hideLegend>
        <RadioCards<UaeInvoiceType>
          dir={langDir(lang)}
          name="ae-invoice-type"
          legend={copy.typeLabel}
          hideLegend
          options={[
            ['full', copy.typeFull],
            ['simplified', copy.typeSimplified],
          ]}
          value={draft.type}
          onChange={(type) => update({ type })}
        />
        {!full ? <p className="text-xs text-muted-foreground">{copy.simplifiedRule}</p> : null}
        <FieldRow cols={3}>
          <TextField id="ae-inv-number" label={copy.invoiceNumber} hint={copy.invoiceNumberHint} value={draft.invoiceNumber} onChange={(invoiceNumber) => update({ invoiceNumber })} ltr />
          <TextField id="ae-inv-issue-date" label={copy.issueDate} type="date" value={draft.issueDate} onChange={(issueDate) => update({ issueDate })} ltr />
          <TextField id="ae-inv-supply-date" label={copy.supplyDate} hint={supplyDateAfterIssue ? copy.supplyDateAfterIssue : undefined} type="date" value={draft.supplyDate} onChange={(supplyDate) => update({ supplyDate })} ltr />
        </FieldRow>
      </Section>

      <Section legend={copy.supplierTitle}>
        <FieldRow cols="party">
          <TextField id="ae-inv-supplier-name" label={copy.name} value={draft.supplier.name} onChange={(name) => updateSupplier({ name })} />
          <TextField id="ae-inv-supplier-trn" label={copy.trn} hint={copy.trnHint} value={draft.supplier.trn} onChange={(trn) => updateSupplier({ trn })} ltr inputMode="numeric" />
          <TextField id="ae-inv-supplier-address" label={copy.address} value={draft.supplier.address} onChange={(address) => updateSupplier({ address })} multiline />
        </FieldRow>
      </Section>

      <Section legend={copy.recipientTitle} hint={full ? undefined : copy.recipientOptional}>
        <FieldRow cols={recipientTrn ? 'party' : 2}>
          <TextField id="ae-inv-recipient-name" label={copy.name} value={draft.recipient.name} onChange={(name) => updateRecipient({ name })} />
          {recipientTrn ? (
            <TextField id="ae-inv-recipient-trn" label={copy.trn} hint={copy.trnHint} value={draft.recipient.trn} onChange={(trn) => updateRecipient({ trn })} ltr inputMode="numeric" />
          ) : null}
          <TextField id="ae-inv-recipient-address" label={copy.address} value={draft.recipient.address} onChange={(address) => updateRecipient({ address })} multiline />
        </FieldRow>
        <div className="flex items-center gap-2">
          <Checkbox
            id="ae-inv-recipient-registered"
            className="border-muted-foreground data-[state=checked]:border-primary"
            checked={draft.recipient.vatRegistered}
            onCheckedChange={(checked) => updateRecipient({ vatRegistered: checked === true })}
          />
          <Label htmlFor="ae-inv-recipient-registered" className="cursor-pointer font-normal leading-normal">
            {copy.recipientRegistered}
          </Label>
        </div>
      </Section>

      <LineTable
        title={copy.linesTitle}
        columns={[
          { label: copy.description, width: 'minmax(0,1fr)' },
          { label: copy.qty, width: '3.25rem' },
          { label: copy.unitPrice, width: '5.5rem' },
          { label: copy.discount, width: '4.5rem' },
          { label: copy.vatCategory, width: '7rem' },
        ]}
        addLabel={copy.addLine}
        onAdd={draft.lines.length < 50 ? () => setDraft((d) => ({ ...d, lines: [...d.lines, createEmptyLine()] })) : undefined}
      >
        {draft.lines.map((line, index) => {
          const n = index + 1
          const id = `ae-inv-line-${index}`
          return (
            <LineRow
              key={index}
              label={copy.lineLabel(n)}
              removeLabel={copy.removeLine(n)}
              onRemove={
                draft.lines.length > 1
                  ? () => setDraft((d) => ({ ...d, lines: d.lines.filter((_, i) => i !== index) }))
                  : undefined
              }
            >
              <LineCell id={`${id}-desc`} label={copy.description} wide>
                <Input id={`${id}-desc`} value={line.description} maxLength={200} autoComplete="off" onChange={(e) => updateLine(index, { description: e.target.value })} />
              </LineCell>
              <LineCell id={`${id}-qty`} label={copy.qty}>
                <Input id={`${id}-qty`} dir="ltr" inputMode="decimal" className="tabular-nums rtl:text-end" value={line.qty} maxLength={200} autoComplete="off" onChange={(e) => updateLine(index, { qty: e.target.value })} />
              </LineCell>
              <LineCell id={`${id}-price`} label={copy.unitPrice}>
                <Input id={`${id}-price`} dir="ltr" inputMode="decimal" className="tabular-nums rtl:text-end" value={line.unitPrice} maxLength={200} autoComplete="off" onChange={(e) => updateLine(index, { unitPrice: e.target.value })} />
              </LineCell>
              <LineCell id={`${id}-discount`} label={copy.discount}>
                <Input id={`${id}-discount`} dir="ltr" inputMode="decimal" className="tabular-nums rtl:text-end" value={line.discount} maxLength={200} autoComplete="off" onChange={(e) => updateLine(index, { discount: e.target.value })} />
              </LineCell>
              <LineCell id={`${id}-cat`} label={copy.vatCategory}>
                <NativeSelect
                  id={`${id}-cat`}
                  value={line.vatCategory}
                  onChange={(e) => updateLine(index, { vatCategory: e.target.value as UaeVatCategory })}
                >
                  {(['standard', 'zero', 'exempt'] as const).map((c) => (
                    <NativeSelectOption key={c} value={c}>
                      {copy.categories[c]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </LineCell>
            </LineRow>
          )
        })}
      </LineTable>

      <div className="px-4 py-3">
        <TextField id="ae-inv-notes" label={copy.notes} value={draft.notes} onChange={(notes) => update({ notes })} multiline />
      </div>
    </ToolForm>
  )

  return (
    <section ref={sectionRef} className="qaftr-wrap pb-24 lg:pb-6">
      <DocumentColumns
        form={
          <>
            <h2 className="sr-only">{copy.formTitle}</h2>
            {form}
          </>
        }
        side={
          <>
            <ToolActions
              ref={summaryRef}
              title={copy.summaryTitle}
              total={{ label: copy.totalPayable, value: formatAed(totals.totalPayable, lang), testId: 'ae-inv-total-payable', ltr: true }}
              rows={[
                { label: copy.totalExclVat, value: formatAed(totals.totalExclVat, lang), testId: 'ae-inv-total-excl', ltr: true },
                { label: copy.totalVat, value: formatAed(totals.totalVat, lang), testId: 'ae-inv-total-vat', ltr: true },
              ]}
              actions={
                <>
                  <Button type="button" onClick={handleDownload} disabled={status === 'generating'}>
                    {status === 'generating' ? <Spinner aria-hidden /> : <DownloadIcon data-icon="inline-start" aria-hidden />}
                    {status === 'generating' ? copy.generating : copy.download}
                  </Button>
                  <Button type="button" variant="outline" onClick={startNextInvoice}>
                    <FilePlusIcon data-icon="inline-start" aria-hidden />
                    {copy.nextInvoice}
                  </Button>
                  <Button type="button" variant="ghost" onClick={clearForm}>
                    {copy.clearForm}
                  </Button>
                </>
              }
            >
              {showIssues && !validation.valid ? (
                <ToolIssues
                  ref={alertRef}
                  title={copy.issuesTitle}
                  messages={validation.issues.map((issue) => issueMessage(copy, issue))}
                />
              ) : null}
              <p role="status" className="min-h-0 text-[0.8125rem] empty:hidden">
                {status === 'done' ? copy.downloaded : status === 'failed' ? copy.pdfFailed : ''}
              </p>
            </ToolActions>
            <RadioCards<UaeInvoiceOutputLang>
              dir={langDir(lang)}
              name="ae-invoice-output"
              legend={copy.outputLangLabel}
              hideLegend
              options={[
                ['ar', copy.outputAr],
                ['en', copy.outputEn],
                ['bilingual', copy.outputBilingual],
              ]}
              value={draft.outputLang}
              onChange={(outputLang) => update({ outputLang })}
            />
          </>
        }
        preview={<InvoicePreview html={previewHtml} title={copy.previewFrameTitle} heading={copy.previewTitle} />}
      />
      <ToolMore
        lang={lang}
        note={
          <>
            <p>
              <span className="font-medium text-foreground">{copy.notEInvoiceTitle}.</span> {copy.notEInvoice}
            </p>
            <p>{copy.draftNote}</p>
          </>
        }
        links={[
          { to: '/ae/tools/e-invoicing-readiness', label: copy.readinessLink },
          { to: '/ae/guides/uae-e-invoicing-2027', label: copy.guideLink },
        ]}
      />
      <MobileInvoiceActionBar
        lang={lang}
        label={copy.actionsBarLabel}
        totalLabel={copy.totalPayable}
        totalText={formatAed(totals.totalPayable, lang)}
        downloadLabel={copy.download}
        busy={status === 'generating'}
        downloading={status === 'generating'}
        sectionRef={sectionRef}
        actionsRef={summaryRef}
        onDownload={() => void handleDownload()}
      />
    </section>
  )
}
