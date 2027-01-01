import { useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronDown, Plus } from 'lucide-react'
import { checkBuyerFormat, parseLocaleDecimal } from '@zatca/shared'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import type { MarketingLang } from '#/lib/marketing/lang'
import type { ClientForm } from '#/lib/workspace/client-form'
import { computeEditorTotals, filledLines, lineProblems } from '#/lib/workspace/invoice-editor'
import type { EditorBusiness, EditorClient, EditorLine, LineField } from '#/lib/workspace/invoice-editor'
import { newLine } from '#/lib/workspace/new-line'
import { digitChars } from '#/lib/workspace/number-input'
import { CustomerDialog } from './CustomerDialog'
import { DocumentTotals } from './DocumentTotals'
import { LineItemsEditor } from './LineItemsEditor'
import { WorkspaceBar, WorkspacePage } from './WorkspaceList'

const MANUAL = 'manual'

export type NewQuote = {
  businessId: string
  clientId?: string
  issueDate: string
  validUntil?: string
  notes?: string
  currency: 'SAR'
  subtotal: string
  vatAmount: string
  total: string
  lineItems: { description: string; qty: string; unitPrice: string; lineTotal: string; sortOrder: number }[]
}

type Props = {
  lang: MarketingLang
  business: Pick<EditorBusiness, 'id' | 'nameAr' | 'nameEn'> | null
  clients: EditorClient[]
  /** Saves a manually typed one-off customer, so it can be reused. */
  onCreateClient: (client: { name: string; vatNumber?: string }) => Promise<{ id: string }>
  onCreateQuote: (quote: NewQuote) => Promise<void>
  /** Save a customer from the pop-up; resolves to the customer's id. */
  onSaveCustomer: (form: ClientForm, id?: string) => Promise<string>
}

const COPY = {
  ar: {
    seller: 'من',
    editSeller: 'تعديل',
    noBusiness: 'لم يتم العثور على منشأة مفعلة. يرجى تهيئة الملف الشخصي.',
    customer: 'العميل',
    manualClient: 'كتابة بيانات العميل يدوياً',
    addCustomer: 'إضافة عميل جديد',
    clientName: 'اسم العميل',
    clientVat: 'الرقم الضريبي للعميل (اختياري)',
    validUntil: 'صلاحية العرض حتى تاريخ',
    more: 'خيارات إضافية',
    notes: 'ملاحظات وشروط إضافية',
    save: 'حفظ عرض السعر',
    saving: 'جاري الحفظ…',
    completeProfile: 'يرجى إكمال بيانات المنشأة أولاً.',
    nameRequired: 'اسم العميل مطلوب.',
    badVat: 'الرقم الضريبي: ١٥ رقماً تبدأ وتنتهي بـ ٣.',
    badLines: 'يرجى ملء البنود وتحديد سعر صحيح أكبر من الصفر.',
    saveFailed: 'حدث خطأ أثناء حفظ عرض السعر.',
  },
  en: {
    seller: 'From',
    editSeller: 'Edit',
    noBusiness: 'No active business setup found.',
    customer: 'Customer',
    manualClient: 'Manual entry',
    addCustomer: 'Add a new customer',
    clientName: 'Customer name',
    clientVat: 'Customer VAT number (optional)',
    validUntil: 'Valid until date',
    more: 'More options',
    notes: 'Additional notes or terms',
    save: 'Save Quote',
    saving: 'Saving…',
    completeProfile: 'Please complete business profile first.',
    nameRequired: 'Customer name is required.',
    badVat: 'VAT number: 15 digits, starting and ending with 3.',
    badLines: 'Please fill all line items with a valid price greater than zero.',
    saveFailed: 'An error occurred while saving the quote.',
  },
}

/** A quote also needs a price above zero on every row the user started. */
function quoteLineProblems(line: EditorLine): LineField[] {
  const problems = lineProblems(line)
  const started = line.description.trim() || line.unitPrice.trim()
  if (started && !problems.includes('unitPrice') && !(parseLocaleDecimal(line.unitPrice) > 0)) problems.push('unitPrice')
  return problems
}

export function WorkspaceQuoteForm({ lang, business, clients, onCreateClient, onCreateQuote, onSaveCustomer }: Props) {
  const copy = COPY[lang]
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  const [clientId, setClientId] = useState(MANUAL)
  const [manualName, setManualName] = useState('')
  const [manualVat, setManualVat] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<EditorLine[]>(() => [newLine()])
  const [error, setError] = useState<string | null>(null)
  const [showProblems, setShowProblems] = useState(false)
  const [addingCustomer, setAddingCustomer] = useState(false)
  const [busy, setBusy] = useState(false)
  const totals = computeEditorTotals(lines)
  /** The typed-in customer already saved by an attempt whose quote then failed. */
  const savedCustomer = useRef<{ typed: string; id: string } | null>(null)

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!business) return setError(copy.completeProfile)
    const manual = clientId === MANUAL
    if (manual && !manualName.trim()) return setError(copy.nameRequired)
    if (manual && checkBuyerFormat({ vatNumber: manualVat }).length) return setError(copy.badVat)
    const items = filledLines(lines)
    if (!items.length || lines.some((line) => quoteLineProblems(line).length)) {
      setShowProblems(true)
      return setError(copy.badLines)
    }

    setBusy(true)
    setError(null)
    try {
      let customerId = clientId
      if (manual) {
        const customer = { name: manualName.trim(), vatNumber: manualVat.trim() || undefined }
        const typed = JSON.stringify(customer)
        if (savedCustomer.current?.typed !== typed) savedCustomer.current = { typed, id: (await onCreateClient(customer)).id }
        customerId = savedCustomer.current.id
      }
      await onCreateQuote({
        businessId: business.id,
        clientId: customerId,
        issueDate: new Date().toISOString(),
        validUntil: validUntil ? new Date(validUntil).toISOString() : undefined,
        notes: notes.trim() || undefined,
        currency: 'SAR',
        // The same calculation the server checks these amounts against.
        subtotal: totals.subtotal,
        vatAmount: totals.vatAmount,
        total: totals.total,
        lineItems: items.map((line, index) => {
          const qty = line.qty.trim() || '1'
          return {
            description: line.description,
            qty,
            unitPrice: line.unitPrice,
            lineTotal: (parseLocaleDecimal(qty) * parseLocaleDecimal(line.unitPrice)).toFixed(2),
            sortOrder: index,
          }
        }),
      })
    } catch (err) {
      console.error(err)
      setError(copy.saveFailed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <form noValidate onSubmit={(e) => void handleSave(e)} className="flex flex-1 flex-col">
        <div className="flex-1">
          <WorkspacePage>
          <div className="@container flex w-full flex-col gap-4">
            <div className="text-sm">
              {business ? (
                <span className="text-muted-foreground">
                  {copy.seller}:{' '}
                  <span className="font-medium text-foreground">{lang === 'en' && business.nameEn ? business.nameEn : business.nameAr}</span>{' '}
                  <Link to="/workspace/business" search={search} className="ms-2 text-xs !text-primary !underline underline-offset-2">
                    {copy.editSeller}
                  </Link>
                </span>
              ) : (
                <p className="text-destructive">{copy.noBusiness}</p>
              )}
            </div>

            <div className="grid grid-cols-2 items-start gap-x-4 gap-y-3 @2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)]">
              <div className="col-span-2 flex min-w-0 flex-col gap-1.5 @2xl:col-span-1">
                <label htmlFor="quote-customer" className="text-sm font-medium text-foreground">
                  {copy.customer}
                </label>
                <div className="flex gap-2">
                  <select
                    id="quote-customer"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value={MANUAL}>{copy.manualClient}</option>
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
                    onClick={() => setAddingCustomer(true)}
                  >
                    <Plus className="size-4" />
                  </Button>
                </div>
              </div>
              <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
                {copy.validUntil}
                <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
              </label>
              {clientId === MANUAL ? (
                <div className="col-span-2 grid gap-x-4 gap-y-3 sm:grid-cols-2 @2xl:col-span-3">
                  <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
                    {copy.clientName}
                    <Input value={manualName} onChange={(e) => setManualName(e.target.value)} />
                  </label>
                  <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
                    {copy.clientVat}
                    <Input dir="ltr" inputMode="numeric" value={manualVat} onChange={(e) => setManualVat(digitChars(e.target.value))} />
                  </label>
                </div>
              ) : null}
            </div>

            <LineItemsEditor
              lang={lang}
              lines={lines}
              setLines={setLines}
              problemsOf={showProblems ? quoteLineProblems : undefined}
              onEdit={() => setError(null)}
            />

            <details className="group border-t border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between py-2.5 text-sm font-medium">
                {copy.more}
                <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
              </summary>
              <div className="pb-3 pt-1">
                <label className="flex flex-col gap-1.5 text-sm">
                  {copy.notes}
                  <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </label>
              </div>
            </details>
          </div>
          </WorkspacePage>
        </div>

        <WorkspaceBar>
          <div className="flex w-full flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-4">
            <DocumentTotals lang={lang} subtotal={totals.subtotal} vatAmount={totals.vatAmount} total={totals.total} />
            {error ? (
              <Alert variant="destructive" className="lg:order-first lg:w-full">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" disabled={busy || !business} className="qaftr-btn-primary lg:ms-auto">
              {busy ? copy.saving : copy.save}
            </Button>
          </div>
        </WorkspaceBar>
      </form>
      {/* Outside the form: the pop-up has its own, and its submit must not reach this one. */}
      {addingCustomer ? (
        <CustomerDialog
          lang={lang}
          client={null}
          onSave={async (values, id) => {
            setClientId(await onSaveCustomer(values, id))
            setError(null)
          }}
          onClose={() => setAddingCustomer(false)}
        />
      ) : null}
    </>
  )
}
