import { useEffect, useMemo, useRef, useState } from 'react'
import { getBillingCopy } from '#/lib/billing/copy'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, ChevronDown, Download, Eye, EyeOff, Plus, Trash2 } from 'lucide-react'
import { downloadInvoicePdf } from '#/lib/instant-invoice/invoice-pdf'
import { formatMoney, getInstantInvoiceCopy } from '#/lib/instant-invoice/copy'
import {
  buildCreateInvoiceInput,
  buildEditorPdfInvoice,
  computeEditorTotals,
  deriveInvoiceType,
  editorIssues,
  lineProblems,
  type LineField,
  type EditorBusiness,
  type EditorClient,
  type EditorLine,
} from '#/lib/workspace/invoice-editor'
import { formatDocDate } from '#/lib/workspace/document-display'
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
import { amountChars } from '#/lib/workspace/number-input'
import { InvoicePagePreview } from './InvoicePagePreview'

export type CreateInvoiceInput = ReturnType<typeof buildCreateInvoiceInput>

type Props = {
  lang: MarketingLang
  business: EditorBusiness | null
  clients: EditorClient[]
  /** Next invoice number, for the preview only (the server assigns the real one). */
  nextSeq: number
  zatcaConnected: boolean
  onSave: (input: CreateInvoiceInput, opts: { sendToZatca: boolean }) => Promise<void>
  /** Save a new customer, or changes to the one with this id; resolves to the customer's id. */
  onSaveCustomer: (form: ClientForm, id?: string) => Promise<string>
}

const CASH = '__cash__'

/**
 * One item per line where the form is wide enough (container query, so opening
 * the preview beside it also switches), two compact lines on a phone.
 */
const ITEM_GRID =
  'grid grid-cols-[4.5rem_7rem_minmax(0,1fr)_2rem] gap-2 @2xl:grid-cols-[1.5rem_minmax(0,1fr)_5rem_8rem_9rem_2rem]'

function getCopy(lang: MarketingLang) {
  return lang === 'ar'
    ? {
        customer: 'العميل',
        cash: 'بيع مباشر (بدون عميل)',
        customerHint: 'اختر عميلاً محفوظاً، أو اضغط + لإضافة عميل جديد. اتركها على «بيع مباشر» للأفراد.',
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
        items: 'البنود',
        description: 'الوصف',
        qty: 'الكمية',
        price: 'السعر',
        lineTotal: 'الإجمالي قبل الضريبة',
        showPreview: 'عرض المعاينة',
        hidePreview: 'إخفاء المعاينة',
        invoiceTypeLabel: 'نوع الفاتورة',
        descriptionPh: 'مثال: خدمات دعم تقني شهرية',
        qtyPh: '١',
        pricePh: '١٬٥٠٠٫٠٠',
        notesPh: 'شروط الدفع أو بيانات التحويل البنكي أو رقم أمر الشراء',
        addLine: 'إضافة بند',
        removeLine: 'حذف البند',
        more: 'خيارات إضافية',
        dueDate: 'تاريخ الاستحقاق',
        supplyDate: 'تاريخ التوريد',
        supplyHint: 'اتركه فارغاً إذا كان التوريد في تاريخ الفاتورة.',
        notes: 'ملاحظات',
        subtotal: 'المجموع قبل الضريبة',
        vat: 'الضريبة 15%',
        total: 'الإجمالي شامل الضريبة',
        saveDraft: 'حفظ كمسودة',
        save: 'حفظ الفاتورة',
        saveAndSend: 'حفظ وإرسال إلى زاتكا',
        pdf: 'تحميل PDF',
        edit: 'تعديل',
        preview: 'معاينة',
        previewTitle: 'معاينة الفاتورة كما ستُطبع',
        livePreview: 'معاينة مباشرة — نفس ملف PDF',
        noLines: 'أضف بنداً واحداً على الأقل بسعر.',
        checkLines: 'راجع البنود المحددة: كل بند يحتاج وصفاً وكمية أكبر من صفر وسعراً صحيحاً.',
        saveFailed: 'تعذر حفظ الفاتورة. حاول مرة أخرى.',
      }
    : {
        customer: 'Customer',
        cash: 'Walk-in sale (no customer)',
        customerHint: 'Choose a saved customer, or tap + to add a new one. Leave on walk-in sale for individuals.',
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
        items: 'Items',
        description: 'Description',
        qty: 'Qty',
        price: 'Price',
        lineTotal: 'Total excl. VAT',
        showPreview: 'Show preview',
        hidePreview: 'Hide preview',
        invoiceTypeLabel: 'Invoice type',
        descriptionPh: 'Monthly IT support services',
        qtyPh: '1',
        pricePh: '1,500.00',
        notesPh: 'Payment terms, bank transfer details or PO number',
        addLine: 'Add item',
        removeLine: 'Remove item',
        more: 'More options',
        dueDate: 'Due date',
        supplyDate: 'Supply date',
        supplyHint: 'Leave empty if supply happens on the invoice date.',
        notes: 'Notes',
        subtotal: 'Subtotal',
        vat: 'VAT 15%',
        total: 'Total incl. VAT',
        saveDraft: 'Save draft',
        save: 'Save invoice',
        saveAndSend: 'Save and send to ZATCA',
        pdf: 'Download PDF',
        edit: 'Edit',
        preview: 'Preview',
        previewTitle: 'Invoice preview as it will print',
        livePreview: 'Live preview — same as the PDF',
        noLines: 'Add at least one item with a price.',
        checkLines: 'Check the marked items: each needs a description, a quantity above zero and a valid price.',
        saveFailed: "Couldn't save the invoice. Try again.",
      }
}

let lineCounter = 0
function newLine(): EditorLine {
  lineCounter += 1
  return { id: `line-${lineCounter}-${Date.now()}`, description: '', qty: '1', unitPrice: '' }
}

export function WorkspaceInvoiceEditor({ lang, business, clients, nextSeq, zatcaConnected, onSave, onSaveCustomer }: Props) {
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
  const [supplyDate, setSupplyDate] = useState(restored?.supplyDate ?? '')
  const [customerDialog, setCustomerDialog] = useState<null | 'add' | 'complete'>(null)
  const [tab, setTab] = useState<'edit' | 'preview'>('edit')
  const [showPreview, setShowPreview] = useState(false)
  const [busy, setBusy] = useState<null | 'draft' | 'save' | 'pdf'>(null)
  const [error, setError] = useState<string | null>(null)
  const [showProblems, setShowProblems] = useState(false)
  const [limitHit, setLimitHit] = useState(false)
  const [issueDate] = useState(() => new Date())
  const tableRef = useRef<HTMLDivElement>(null)

  const client = clients.find((c) => c.id === clientId) ?? null
  const invoiceType = deriveInvoiceType(client)
  const totals = useMemo(() => computeEditorTotals(lines), [lines])
  const issues = editorIssues({ business, client, lines })
  const pdfInvoice = useMemo(
    () =>
      buildEditorPdfInvoice({
        business,
        client,
        lines,
        notes,
        supplyDate,
        issueDate,
        seqNumber: nextSeq,
        cashCustomerName: lang === 'ar' ? 'عميل نقدي' : 'Cash customer',
      }),
    [business, client, lines, notes, supplyDate, issueDate, nextSeq, lang],
  )

  const businessId = business?.id
  useEffect(() => {
    if (!businessId) return
    const started = Boolean(notes.trim()) || lines.some((line) => line.description.trim() || line.unitPrice.trim())
    if (started) saveEditorDraft({ businessId, clientId, lines, notes, dueDate, supplyDate })
    else clearEditorDraft()
  }, [businessId, clientId, lines, notes, dueDate, supplyDate])

  function updateLine(id: string, patch: Partial<EditorLine>) {
    setLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...patch } : line)))
    setError(null)
  }

  function addLine() {
    setLines((prev) => [...prev, newLine()])
    requestAnimationFrame(() => {
      const inputs = tableRef.current?.querySelectorAll<HTMLInputElement>('input[data-field="description"]')
      inputs?.[inputs.length - 1]?.focus()
    })
  }

  function removeLine(id: string) {
    setLines((prev) => (prev.length === 1 ? [newLine()] : prev.filter((line) => line.id !== id)))
  }

  async function save(status: 'draft' | 'unpaid') {
    if (!business) return
    if (lines.some((line) => lineProblems(line).length)) {
      setShowProblems(true)
      setError(copy.checkLines)
      return
    }
    if (issues.includes('NO_LINES')) {
      setError(copy.noLines)
      return
    }
    setBusy(status === 'draft' ? 'draft' : 'save')
    setError(null)
    setLimitHit(false)
    try {
      const input = buildCreateInvoiceInput({ business, client, lines, notes, supplyDate, dueDate, issueDate: new Date(), status })
      await onSave(input, { sendToZatca: status === 'unpaid' && zatcaConnected && !issues.includes('BUYER_INCOMPLETE') })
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
    setBusy('pdf')
    try {
      await downloadInvoicePdf(pdfInvoice, lang)
    } finally {
      setBusy(null)
    }
  }

  const sellerName = business ? (lang === 'en' && business.nameEn ? business.nameEn : business.nameAr) : null
  const canSave = Boolean(business) && busy === null

  const form = (
    <div className="@container mx-auto flex w-full max-w-6xl flex-col gap-4">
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
          <span className="text-muted-foreground" data-testid="invoice-meta">
            <bdi className="font-medium text-foreground">{`INV-${String(nextSeq).padStart(3, '0')}`}</bdi>
            {' · '}
            {formatDocDate(issueDate, lang)}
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
                aria-describedby={client ? undefined : 'invoice-customer-hint'}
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
            {client ? null : (
              <p id="invoice-customer-hint" data-testid="customer-hint" className="text-xs text-muted-foreground">
                {copy.customerHint}
              </p>
            )}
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
          <p className="flex flex-wrap items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <AlertTriangle className="size-3.5" />
            {copy.buyerIncomplete}
            <button type="button" className="font-medium underline" onClick={() => setCustomerDialog('complete')}>
              {copy.completeCustomer}
            </button>
          </p>
        ) : null}
      </section>

      <section className="flex flex-col gap-2" ref={tableRef}>
        <h2 className="text-sm font-semibold text-foreground @2xl:sr-only">{copy.items}</h2>
        <div className="overflow-hidden rounded-md border border-border">
          <div
            data-testid="item-columns"
            aria-hidden
            className={cn(
              ITEM_GRID,
              'border-b border-border bg-muted/50 px-2 py-1.5 text-xs font-medium text-muted-foreground',
            )}
          >
            <span className="hidden @2xl:block">#</span>
            <span className="hidden @2xl:block">{copy.description}</span>
            <span className="px-1 @2xl:text-right">{copy.qty}</span>
            <span className="px-1 @2xl:text-right">{copy.price}</span>
            <span className="col-span-2 text-right @2xl:col-span-1">{copy.lineTotal}</span>
          </div>
          <ul className="divide-y divide-border">
            {lines.map((line, index) => {
              const computed = computeEditorTotals([line]).lineItems[0]
              const problems = showProblems ? lineProblems(line) : []
              const invalid = (field: LineField) => problems.includes(field) || undefined
              return (
                <li key={line.id} className={cn(ITEM_GRID, 'items-center px-2 py-2 @2xl:py-1')}>
                  <span className="hidden text-xs tabular-nums text-muted-foreground @2xl:block" aria-hidden>
                    {index + 1}
                  </span>
                  <Input
                    data-field="description"
                    aria-label={`${copy.description} ${index + 1}`}
                    placeholder={copy.descriptionPh}
                    value={line.description}
                    aria-invalid={invalid('description')}
                    onChange={(e) => updateLine(line.id, { description: e.target.value })}
                    className="col-span-3 @2xl:col-span-1"
                  />
                  <Input
                    aria-label={`${copy.qty} ${index + 1}`}
                    inputMode="decimal"
                    dir="ltr"
                    placeholder={copy.qtyPh}
                    value={line.qty}
                    aria-invalid={invalid('qty')}
                    onChange={(e) => updateLine(line.id, { qty: amountChars(e.target.value) })}
                    className="@2xl:text-right"
                  />
                  <Input
                    aria-label={`${copy.price} ${index + 1}`}
                    inputMode="decimal"
                    dir="ltr"
                    placeholder={copy.pricePh}
                    value={line.unitPrice}
                    aria-invalid={invalid('unitPrice')}
                    onChange={(e) => updateLine(line.id, { unitPrice: amountChars(e.target.value) })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && index === lines.length - 1) {
                        e.preventDefault()
                        addLine()
                      }
                    }}
                    className="@2xl:text-right"
                  />
                  <span
                    data-testid="line-total"
                    className="col-span-2 text-right text-sm tabular-nums text-foreground @2xl:col-span-1"
                  >
                    {computed ? formatMoney(computed.lineTotal, lang) : '—'}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="col-start-4 row-start-1 size-8 text-muted-foreground @2xl:col-start-6"
                    aria-label={`${copy.removeLine} ${index + 1}`}
                    onClick={() => removeLine(line.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              )
            })}
          </ul>
        </div>
        <Button type="button" variant="outline" size="sm" className="self-start gap-1.5" onClick={addLine}>
          <Plus className="size-3.5" />
          {copy.addLine}
        </Button>
      </section>

      <details className="group rounded-md border border-border">
        <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-sm font-medium">
          {copy.more}
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid gap-4 border-t border-border p-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm">
            {copy.supplyDate}
            <Input type="date" value={supplyDate} onChange={(e) => setSupplyDate(e.target.value)} />
            <span className="text-xs text-muted-foreground">{copy.supplyHint}</span>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            {copy.notes}
            <Textarea rows={2} placeholder={copy.notesPh} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </div>
      </details>
    </div>
  )

  const summary = (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-4">
      <dl className="flex items-baseline gap-x-4 xl:gap-x-5 text-sm" data-testid="invoice-totals">
        <div className="hidden gap-2 text-muted-foreground lg:flex">
          <dt>{copy.subtotal}</dt>
          <dd className="tabular-nums">{formatMoney(totals.subtotal, lang)}</dd>
        </div>
        <div className="hidden gap-2 text-muted-foreground lg:flex">
          <dt>{copy.vat}</dt>
          <dd className="tabular-nums">{formatMoney(totals.vatAmount, lang)}</dd>
        </div>
        <div className="flex flex-1 justify-between gap-2 text-base font-semibold">
          <dt>{copy.total}</dt>
          <dd className="tabular-nums">{formatMoney(totals.total, lang)}</dd>
        </div>
      </dl>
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
      <div className="flex flex-wrap gap-2 lg:ms-auto">
        <Button
          variant="ghost"
          className="hidden gap-1.5 lg:inline-flex"
          aria-expanded={showPreview}
          aria-controls="invoice-preview"
          onClick={() => setShowPreview((open) => !open)}
        >
          {showPreview ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          {showPreview ? copy.hidePreview : copy.showPreview}
        </Button>
        <Button variant="outline" disabled={!canSave} onClick={() => void save('draft')}>
          {busy === 'draft' ? <Spinner className="size-4" /> : null}
          {copy.saveDraft}
        </Button>
        <Button className="qaftr-btn-primary order-first flex-1 lg:order-none lg:flex-none" disabled={!canSave} onClick={() => void save('unpaid')}>
          {busy === 'save' ? <Spinner className="size-4" /> : null}
          {zatcaConnected && !issues.includes('BUYER_INCOMPLETE') ? copy.saveAndSend : copy.save}
        </Button>
      </div>
    </div>
  )

  const preview = (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{copy.livePreview}</span>
        <Button variant="ghost" size="sm" className="gap-1.5" disabled={busy !== null || totals.lineItems.length === 0} onClick={() => void downloadPdf()}>
          {busy === 'pdf' ? <Spinner className="size-3.5" /> : <Download className="size-3.5" />}
          {copy.pdf}
        </Button>
      </div>
      <InvoicePagePreview invoice={pdfInvoice} lang={lang} title={copy.previewTitle} includeQr={totals.lineItems.length > 0 && Boolean(business?.vatNumber)} />
    </div>
  )

  return (
    <div className="flex flex-1 flex-col">
      <div className="sticky top-0 z-10 flex gap-1 border-b border-border bg-card p-2 lg:hidden" role="tablist">
        {(['edit', 'preview'] as const).map((id) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              'flex-1 rounded-md py-2 text-sm font-medium',
              tab === id ? 'bg-accent text-foreground' : 'text-muted-foreground',
            )}
          >
            {id === 'edit' ? copy.edit : copy.preview}
          </button>
        ))}
      </div>
      <div
        className={cn(
          'grid flex-1 grid-cols-[minmax(0,1fr)] gap-0',
          showPreview && 'lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)]',
        )}
      >
        <div className={cn('p-5 lg:py-4', tab === 'preview' && 'hidden lg:block')}>{form}</div>
        <div
          id="invoice-preview"
          className={cn(
            'border-border bg-muted/30 p-5 lg:border-s',
            tab === 'edit' && 'hidden',
            showPreview ? 'lg:block' : 'lg:hidden',
          )}
        >
          <div className="lg:sticky lg:top-5">{preview}</div>
        </div>
      </div>
      <div className="sticky bottom-0 z-10 border-t border-border bg-card p-3 lg:px-5">{summary}</div>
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
