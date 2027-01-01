import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { getBillingCopy } from '#/lib/billing/copy'
import { Link } from '@tanstack/react-router'
import { priceDecimalsOk } from '@zatca/shared'
import { AlertTriangle, ChevronDown, Download, Eye, Pencil, Plus } from 'lucide-react'
import { downloadInvoicePdf } from '#/lib/instant-invoice/invoice-pdf'
import { getInstantInvoiceCopy } from '#/lib/instant-invoice/copy'
import {
  buildCreateInvoiceInput,
  buildEditorPdfInvoice,
  computeEditorTotals,
  deriveInvoiceType,
  editorIssues,
  lineProblems,
  type EditorBusiness,
  type EditorClient,
  type EditorLine,
} from '#/lib/workspace/invoice-editor'
import { clearEditorDraft, loadEditorDraft, saveEditorDraft } from '#/lib/workspace/editor-draft'
import type { MarketingLang } from '#/lib/marketing/lang'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Spinner } from '#/components/ui/spinner'
import { Textarea } from '#/components/ui/textarea'
import { cn } from '#/lib/utils'
import type { ClientForm } from '#/lib/workspace/client-form'
import { CustomerDialog } from './CustomerDialog'
import { newLine } from '#/lib/workspace/new-line'
import { DocumentTotals } from './DocumentTotals'
import { LineItemsEditor } from './LineItemsEditor'
import { WorkspaceBar, WorkspacePage } from './WorkspaceList'
import { InvoicePagePreview } from './InvoicePagePreview'

export type CreateInvoiceInput = ReturnType<typeof buildCreateInvoiceInput>

type Props = {
  lang: MarketingLang
  business: EditorBusiness | null
  clients: EditorClient[]
  /** Next invoice number, for the preview only (the server assigns the real one). */
  nextSeq: number
  zatcaConnected: boolean
  /** The business is connected: a tax invoice is given out only after ZATCA clears it. */
  clearanceFirst?: boolean
  /** Not known yet whether it is. */
  clearanceLoading?: boolean
  /** Pro: no Qaftr line on the PDF. */
  hideBranding?: boolean
  onSave: (input: CreateInvoiceInput) => Promise<void>
  /** Save a new customer, or changes to the one with this id; resolves to the customer's id. */
  onSaveCustomer: (form: ClientForm, id?: string) => Promise<string>
}

const CASH = '__cash__'

function getCopy(lang: MarketingLang) {
  return lang === 'ar'
    ? {
        customer: 'العميل',
        cash: 'بيع مباشر (بدون عميل)',
        addCustomer: 'إضافة عميل جديد',
        typeStandard: 'فاتورة ضريبية',
        typeSimplified: 'فاتورة ضريبية مبسطة',
        whyStandard: 'لأن العميل لديه رقم ضريبي',
        whySimplified: 'للأفراد والبيع النقدي',
        buyerIncomplete: 'عنوان العميل غير مكتمل، وهو مطلوب في الفاتورة الضريبية.',
        completeCustomer: 'أكمل بيانات العميل',
        noBusiness: 'أكمل ملف المنشأة أولاً لتظهر بياناتك على الفاتورة.',
        openSettings: 'فتح الإعدادات',
        seller: 'من',
        editSeller: 'تعديل',
        backToForm: 'العودة إلى التعديل',
        invoiceTypeLabel: 'نوع الفاتورة',
        notesPh: 'شروط الدفع',
        more: 'خيارات إضافية',
        dueDate: 'تاريخ الاستحقاق',
        poNumber: 'رقم أمر الشراء',
        supplyDate: 'تاريخ التوريد',
        notes: 'ملاحظات',
        saveDraft: 'حفظ كمسودة',
        save: 'حفظ الفاتورة',
        saveAndSend: 'حفظ وإرسال إلى زاتكا',
        clearFirst: 'يمكنك تنزيل الفاتورة بعد حفظها واعتماد الهيئة لها.',
        pdf: 'تحميل PDF',
        preview: 'معاينة',
        previewTitle: 'معاينة الفاتورة كما ستُطبع',
        noLines: 'أضف بنداً واحداً على الأقل بسعر.',
        checkLines: 'راجع البنود المحددة: كل بند يحتاج وصفاً وكمية أكبر من صفر وسعراً صحيحاً.',
        saveFailed: 'تعذر حفظ الفاتورة. حاول مرة أخرى.',
      }
    : {
        customer: 'Customer',
        cash: 'Walk-in sale (no customer)',
        addCustomer: 'Add a new customer',
        typeStandard: 'Tax invoice',
        typeSimplified: 'Simplified tax invoice',
        whyStandard: 'because the customer has a VAT number',
        whySimplified: 'for individuals and cash sales',
        buyerIncomplete: "The customer's address is incomplete. A tax invoice needs it.",
        completeCustomer: 'Complete customer details',
        noBusiness: 'Complete your business profile first so your details appear on the invoice.',
        openSettings: 'Open settings',
        seller: 'From',
        editSeller: 'Edit',
        backToForm: 'Back to editing',
        invoiceTypeLabel: 'Invoice type',
        notesPh: 'Payment terms',
        more: 'More options',
        dueDate: 'Due date',
        poNumber: 'PO number',
        supplyDate: 'Supply date',
        notes: 'Notes',
        saveDraft: 'Save draft',
        save: 'Save invoice',
        saveAndSend: 'Save and send to ZATCA',
        clearFirst: 'You can download this invoice once it is saved and ZATCA has cleared it.',
        pdf: 'Download PDF',
        preview: 'Preview',
        previewTitle: 'Invoice preview as it will print',
        noLines: 'Add at least one item with a price.',
        checkLines: 'Check the marked items: each needs a description, a quantity above zero and a valid price.',
        saveFailed: "Couldn't save the invoice. Try again.",
      }
}

export function WorkspaceInvoiceEditor({ lang, business, clients, nextSeq, zatcaConnected, clearanceFirst = false, clearanceLoading = false, hideBranding = false, onSave, onSaveCustomer }: Props) {
  const copy = getCopy(lang)
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  // Unsaved work from before the user left to add a customer, upgrade or refresh.
  const [restored] = useState(() => loadEditorDraft(business?.id))
  const [clientId, setClientId] = useState<string>(
    () => clients.find((c) => c.id === restored?.clientId)?.id ?? CASH,
  )
  const [lines, setLines] = useState<EditorLine[]>(() => restored?.lines ?? [newLine()])
  const [notes, setNotes] = useState(restored?.notes ?? '')
  const [dueDate, setDueDate] = useState(restored?.dueDate ?? '')
  const [poNumber, setPoNumber] = useState(restored?.poNumber ?? '')
  const [supplyDate, setSupplyDate] = useState(restored?.supplyDate ?? '')
  const [customerDialog, setCustomerDialog] = useState<null | 'add' | 'complete'>(null)
  const [previewing, setPreviewing] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  /** Where the form was scrolled to when Preview opened. WorkspaceShell's content box, the parent, scrolls. */
  const formScroll = useRef<number | null>(null)
  useLayoutEffect(() => {
    const scroller = rootRef.current?.parentElement
    if (!scroller || formScroll.current === null) return
    scroller.scrollTop = previewing ? 0 : formScroll.current
  }, [previewing])
  const [busy, setBusy] = useState<null | 'draft' | 'save' | 'pdf'>(null)
  const [error, setError] = useState<string | null>(null)
  const [showProblems, setShowProblems] = useState(false)
  const [limitHit, setLimitHit] = useState(false)
  const [issueDate] = useState(() => new Date())

  const client = clients.find((c) => c.id === clientId) ?? null
  const invoiceType = deriveInvoiceType(client)
  const clearFirst = clearanceFirst && invoiceType === 'standard'
  const holdPdf = clearFirst || (clearanceLoading && invoiceType === 'standard')
  const totals = useMemo(() => computeEditorTotals(lines), [lines])
  const issues = editorIssues({ business, client, lines })
  const pdfInvoice = useMemo(
    () =>
      ({ hideBranding, ...buildEditorPdfInvoice({
        business,
        client,
        lines,
        notes,
        supplyDate,
        dueDate,
        poNumber,
        issueDate,
        seqNumber: nextSeq,
        cashCustomerName: lang === 'ar' ? 'عميل نقدي' : 'Cash customer',
      }) }),
    [hideBranding, business, client, lines, notes, supplyDate, dueDate, poNumber, issueDate, nextSeq, lang],
  )

  const businessId = business?.id
  useEffect(() => {
    if (!businessId) return
    const started = Boolean(notes.trim()) || lines.some((line) => line.description.trim() || line.unitPrice.trim())
    if (started) saveEditorDraft({ businessId, clientId, lines, notes, dueDate, poNumber, supplyDate })
    else clearEditorDraft()
  }, [businessId, clientId, lines, notes, dueDate, poNumber, supplyDate])

  async function save(status: 'draft' | 'unpaid') {
    if (!business) return
    if (lines.some((line) => lineProblems(line).length)) {
      setPreviewing(false)
      setShowProblems(true)
      setError(copy.checkLines)
      return
    }
    if (issues.includes('NO_LINES')) {
      setPreviewing(false)
      setError(copy.noLines)
      return
    }
    setBusy(status === 'draft' ? 'draft' : 'save')
    setError(null)
    setLimitHit(false)
    try {
      const input = buildCreateInvoiceInput({ business, client, lines, notes, supplyDate, dueDate, poNumber, issueDate: new Date(), status })
      await onSave(input)
      clearEditorDraft()
    } catch (err) {
      // Server error codes (e.g. FREE_INVOICE_LIMIT) have their own message.
      const code = err instanceof Error ? err.message : ''
      setLimitHit(code === 'FREE_INVOICE_LIMIT')
      setError(getInstantInvoiceCopy(lang).errors[code] ?? copy.saveFailed)
    } finally {
      setBusy(null)
    }
  }

  async function downloadPdf() {
    // The PDF would show the price rounded.
    if (!lines.every((line) => priceDecimalsOk(line.unitPrice))) {
      setPreviewing(false)
      setError(getInstantInvoiceCopy(lang).errors.LINE_PRICE_DECIMALS!)
      return
    }
    setBusy('pdf')
    setError(null)
    setLimitHit(false)
    try {
      await downloadInvoicePdf(pdfInvoice, lang)
    } catch (err) {
      const { errors } = getInstantInvoiceCopy(lang)
      setError(errors[err instanceof Error ? err.message : ''] ?? errors.PDF_EXPORT_FAILED!)
    } finally {
      setBusy(null)
    }
  }

  const sellerName = business ? (lang === 'en' && business.nameEn ? business.nameEn : business.nameAr) : null
  const canSave = Boolean(business) && busy === null

  const form = (
    <div className="@container flex w-full flex-col gap-4">
      {!business ? (
        <Alert>
          <AlertTriangle className="size-4" />
          <AlertDescription className="flex flex-wrap items-center gap-2">
            {copy.noBusiness}
            <Link to="/workspace/business" search={search} className="font-medium text-primary underline">
              {copy.openSettings}
            </Link>
          </AlertDescription>
        </Alert>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
          <span className="text-muted-foreground">
            {copy.seller}: <span className="font-medium text-foreground">{sellerName}</span>{' '}
            <Link to="/workspace/business" search={search} className="ms-2 text-xs !text-primary !underline underline-offset-2">
              {copy.editSeller}
            </Link>
          </span>
        </div>
      )}

      <section className="flex flex-col gap-2">
        <div className="grid grid-cols-2 items-start gap-x-4 gap-y-3 @2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)]">
          <div className="col-span-2 flex min-w-0 flex-col gap-1.5 @2xl:col-span-1">
            <label htmlFor="invoice-customer" className="text-sm font-medium text-foreground">
              {copy.customer}
            </label>
            <div className="flex gap-2">
              <select
                id="invoice-customer"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value={CASH}>{copy.cash}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-10 shrink-0 lg:size-8"
                aria-label={copy.addCustomer}
                title={copy.addCustomer}
                onClick={() => setCustomerDialog('add')}
              >
                <Plus className="size-4" />
              </Button>
            </div>
          </div>
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
            {copy.dueDate}
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
          <div className="flex flex-col gap-1.5" data-testid="invoice-type">
            <span className="text-sm font-medium">{copy.invoiceTypeLabel}</span>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground @2xl:min-h-8">
              <span
                className={cn(
                  'rounded-md px-2 py-0.5 font-medium',
                  invoiceType === 'standard' ? 'bg-primary/10 text-primary' : 'bg-muted text-foreground',
                )}
              >
                {invoiceType === 'standard' ? copy.typeStandard : copy.typeSimplified}
              </span>
              {invoiceType === 'standard' ? copy.whyStandard : copy.whySimplified}
            </p>
          </div>
        </div>
        {issues.includes('BUYER_INCOMPLETE') ? (
          <p className="flex flex-wrap items-center gap-2 rounded-md bg-orange-50 px-3 py-2 text-xs text-orange-800">
            <AlertTriangle className="size-3.5" />
            {copy.buyerIncomplete}
            <button type="button" className="font-medium underline" onClick={() => setCustomerDialog('complete')}>
              {copy.completeCustomer}
            </button>
          </p>
        ) : null}
      </section>

      <LineItemsEditor
        lang={lang}
        lines={lines}
        setLines={setLines}
        problemsOf={showProblems ? lineProblems : undefined}
        onEdit={() => setError(null)}
      />

      <details className="group border-t border-border">
        <summary className="flex cursor-pointer list-none items-center justify-between py-2.5 text-sm font-medium">
          {copy.more}
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid gap-4 pb-3 pt-1 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm">
            {copy.supplyDate}
            <Input type="date" value={supplyDate} onChange={(e) => setSupplyDate(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            {copy.poNumber}
            <Input value={poNumber} maxLength={50} dir="auto" onChange={(e) => setPoNumber(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm sm:col-span-2">
            {copy.notes}
            <Textarea rows={2} placeholder={copy.notesPh} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </div>
      </details>
    </div>
  )

  const summary = (
    <div className="flex w-full flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-4">
      <DocumentTotals lang={lang} subtotal={totals.subtotal} vatAmount={totals.vatAmount} total={totals.total} />
      {error ? (
        <p className="text-sm text-destructive lg:order-first lg:w-full" role="alert">
          {error}
          {limitHit ? (
            <>
              {' '}
              <Link
                to="/workspace/billing"
                search={lang === 'en' ? { lang: 'en' as const } : {}}
                className="font-semibold text-primary underline"
              >
                {getBillingCopy(lang).upgradeLink}
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      {previewing && clearFirst ? <p className="text-sm text-muted-foreground">{copy.clearFirst}</p> : null}
      <div className="flex flex-wrap gap-2 lg:ms-auto">
        <Button
          type="button"
          variant="outline"
          className="flex-1 gap-1.5 lg:flex-none"
          onClick={() => {
            if (!previewing) formScroll.current = rootRef.current?.parentElement?.scrollTop ?? 0
            setPreviewing(!previewing)
          }}
        >
          {previewing ? <Pencil className="size-4" /> : <Eye className="size-4" />}
          {previewing ? copy.backToForm : copy.preview}
        </Button>
        {previewing ? (
          <Button
            type="button"
            variant="outline"
            className="flex-1 gap-1.5 lg:flex-none"
            disabled={busy !== null || totals.lineItems.length === 0 || holdPdf}
            onClick={() => void downloadPdf()}
          >
            {busy === 'pdf' ? <Spinner className="size-4" /> : <Download className="size-4" />}
            {copy.pdf}
          </Button>
        ) : null}
        <Button variant="outline" className="flex-1 lg:flex-none" disabled={!canSave} onClick={() => void save('draft')}>
          {busy === 'draft' ? <Spinner className="size-4" /> : null}
          {copy.saveDraft}
        </Button>
        <Button className="qaftr-btn-primary order-first w-full lg:order-none lg:w-auto" disabled={!canSave} onClick={() => void save('unpaid')}>
          {busy === 'save' ? <Spinner className="size-4" /> : null}
          {zatcaConnected && !issues.includes('BUYER_INCOMPLETE') ? copy.saveAndSend : copy.save}
        </Button>
      </div>
    </div>
  )

  return (
    <div ref={rootRef} className="flex flex-1 flex-col">
      {/* Both stay mounted, so going back finds the form as it was left. */}
      <div className="flex-1" hidden={previewing}>
        <WorkspacePage>{form}</WorkspacePage>
      </div>
      <div className="flex-1 bg-muted/40 lg:py-6" hidden={!previewing}>
        <div className="mx-auto max-w-[794px]">
          <InvoicePagePreview
            invoice={pdfInvoice}
            lang={lang}
            title={copy.previewTitle}
            includeQr={totals.lineItems.length > 0 && Boolean(business?.vatNumber)}
          />
        </div>
      </div>
      <WorkspaceBar>{summary}</WorkspaceBar>
      {customerDialog ? (
        <CustomerDialog
          lang={lang}
          client={customerDialog === 'complete' ? client : null}
          onSave={async (values, id) => setClientId(await onSaveCustomer(values, id))}
          onClose={() => setCustomerDialog(null)}
        />
      ) : null}
    </div>
  )
}
