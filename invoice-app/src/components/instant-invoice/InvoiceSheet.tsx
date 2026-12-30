import { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Plus, Trash2 } from 'lucide-react'
import {
  computeDraftTotals,
  computeLineVat,
  draftInvoiceType,
  encodeZatcaQr,
  getSaudiInvoiceTitle,
  normalizeSaudiVatNumber,
  supplyDateHint,
} from '@zatca/shared'
import type { InstantInvoiceDraft, InstantLineItem } from '@zatca/shared'
import { Button } from '#/components/ui/button'
import { FieldError } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { getInstantInvoiceCopy } from '#/lib/instant-invoice/copy'
import { LABELS, displayCurrency } from '#/lib/instant-invoice/invoice-pdf'
import type { LabelKey } from '#/lib/instant-invoice/invoice-pdf'
import { focusField, pricedDraft } from '#/lib/instant-invoice/validation'
import type { MarketingLang } from '#/lib/marketing/lang'
import { formatDocDate } from '#/lib/workspace/document-display'
import { amountChars, digitChars } from '#/lib/workspace/number-input'
import { cn } from '#/lib/utils'
import { QrSvg } from './QrSvg'

/** One row per item where the sheet is wide enough, two short rows on a phone. */
const ROW = 'grid grid-cols-[3.5rem_6rem_minmax(0,1fr)_2.25rem] items-start gap-x-2 gap-y-1.5'
const ROW_WIDE = {
  standard: '@lg:grid-cols-[minmax(0,1fr)_3.25rem_6rem_4.75rem_6rem_2rem]',
  simplified: '@lg:grid-cols-[minmax(0,1fr)_3.25rem_6.5rem_6.5rem_2rem]',
}

/** Empty fields are dashed, so what is left to fill stands out; 16px on phones stops iOS zooming in. */
const FIELD = 'h-9 px-2 text-base shadow-none md:h-8 md:text-[0.8125rem]'
const EMPTY = 'border-dashed border-primary/45 bg-[#f6faf8]!'

const money = (value: string, lang: MarketingLang) =>
  Number(value).toLocaleString(lang === 'en' ? 'en-SA' : 'ar-SA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

type SheetProps = {
  lang: MarketingLang
  draft: InstantInvoiceDraft
  /** The three digits after INV-. */
  number: string
  /** Null until the page is ready in the browser: "today" depends on the visitor. */
  issueDate: Date | null
  /** Every required field is filled, so the QR code can be made. */
  ready: boolean
  errors: Partial<Record<string, string>>
  onChange: (patch: Partial<InstantInvoiceDraft>) => void
  onNumberBlur: () => void
  onVatBlur: (key: 'sellerVat' | 'clientVat') => void
  onLineBlur: () => void
  onLineChange: (id: string, patch: Partial<InstantLineItem>) => void
  onAddLine: () => void
  onRemoveLine: (id: string) => void
}

/** The invoice itself, with every value typed straight onto it. */
export function InvoiceSheet({
  lang,
  draft,
  number,
  issueDate,
  ready,
  errors,
  onChange,
  onNumberBlur,
  onVatBlur,
  onLineBlur,
  onLineChange,
  onAddLine,
  onRemoveLine,
}: SheetProps) {
  const copy = getInstantInvoiceCopy(lang)
  const other: MarketingLang = lang === 'ar' ? 'en' : 'ar'
  const type = draftInvoiceType(draft)
  const isStandard = type === 'standard'
  const title = getSaudiInvoiceTitle(type)
  const currency = displayCurrency('SAR', lang)
  const [opened, setOpened] = useState({ buyer: false, dueDate: false, supplyDate: false, notes: false })
  const show = {
    buyer: isStandard || opened.buyer || !!draft.clientName,
    dueDate: opened.dueDate || !!draft.dueDate,
    supplyDate: opened.supplyDate || !!draft.supplyDate,
    notes: opened.notes || !!draft.notes,
  }

  const { totals, lines } = useMemo(() => {
    const priced = pricedDraft(draft)
    return {
      totals: computeDraftTotals(priced),
      lines: priced.lineItems.map((item) => computeLineVat(computeDraftTotals({ ...priced, lineItems: [item] }).lineItems).at(0)),
    }
  }, [draft])

  const qrPayload = useMemo(() => {
    if (!ready || !issueDate) return null
    try {
      return encodeZatcaQr({
        sellerName: draft.sellerName.trim(),
        vatNumber: normalizeSaudiVatNumber(draft.sellerVat),
        timestamp: issueDate.toISOString(),
        invoiceTotal: Number(totals.total).toFixed(2),
        vatTotal: Number(totals.vatAmount).toFixed(2),
      })
    } catch {
      return null
    }
  }, [ready, issueDate, draft.sellerName, draft.sellerVat, totals])

  function open(key: keyof typeof opened, id: string) {
    flushSync(() => setOpened((prev) => ({ ...prev, [key]: true })))
    focusField(id)
  }

  function addLine() {
    flushSync(onAddLine)
    focusField(`invoice-line-${draft.lineItems.length}-desc`)
  }

  function removeLine(id: string, index: number) {
    flushSync(() => onRemoveLine(id))
    focusField(`invoice-line-${Math.max(0, index - 1)}-desc`)
  }

  const vatRate = { ar: ' ١٥٪', en: ' 15%' }
  const label = (key: LabelKey, stack?: string, rate?: typeof vatRate) => (
    <>
      <span className={stack}>{`${LABELS[key][lang]}${rate?.[lang] ?? ''}`}</span>{' '}
      {/* The span keeps the page's alignment; a block <bdi> would align by its own script. */}
      <span className={cn('text-[0.92em] font-normal', stack)}>
        <bdi lang={other}>{`${LABELS[key][other]}${rate?.[other] ?? ''}`}</bdi>
      </span>
    </>
  )

  /** What every field shares: id, value state, error link. */
  const field = (id: string, value: string, errorKey: string) => ({
    id,
    value,
    'aria-invalid': !!errors[errorKey] || undefined,
    'aria-describedby': errors[errorKey] ? `${id}-error` : undefined,
    className: cn(FIELD, !value && EMPTY),
  })
  const error = (id: string, errorKey: string, className?: string) =>
    errors[errorKey] ? (
      <FieldError id={`${id}-error`} className={cn('text-xs', className)}>
        {errors[errorKey]}
      </FieldError>
    ) : null

  const textRow = (id: string, key: 'sellerAddress' | 'clientName' | 'clientAddress', text: string, props: React.ComponentProps<'input'>) => (
    <PartyRow id={id} label={text} error={error(id, key)}>
      <Input {...field(id, draft[key] ?? '', key)} {...props} onChange={(e) => onChange({ [key]: e.target.value })} />
    </PartyRow>
  )
  const vatRow = (id: string, key: 'sellerVat' | 'clientVat', text: string) => (
    <PartyRow id={id} label={text} error={error(id, key)}>
      <Input
        {...field(id, draft[key], key)}
        dir={draft[key] ? 'ltr' : undefined}
        inputMode="numeric"
        maxLength={20}
        placeholder={copy.vatPh}
        aria-required
        onChange={(e) => onChange({ [key]: e.target.value })}
        onBlur={() => onVatBlur(key)}
      />
    </PartyRow>
  )

  return (
    <div
      role="group"
      aria-label={copy.sheet.label}
      className="@container rounded-md bg-white p-3.5 text-[0.8125rem] leading-normal text-foreground [--ring:var(--qaftr-green)] sm:p-5"
    >
      <div className="flex items-start justify-between gap-4 border-b-2 border-primary pb-3">
        <div className="min-w-0 flex-1 @lg:max-w-80">
          <label htmlFor="seller-name" className="sr-only">
            {copy.sellerName}
          </label>
          <Input
            {...field('seller-name', draft.sellerName, 'sellerName')}
            className={cn(FIELD, 'h-10 font-bold text-primary placeholder:font-semibold md:h-10 md:text-base', !draft.sellerName && EMPTY)}
            placeholder={copy.sellerNamePh}
            autoComplete="organization"
            aria-required
            onChange={(e) => onChange({ sellerName: e.target.value })}
          />
          {error('seller-name', 'sellerName', 'mt-1')}
        </div>
        <div className="shrink-0 text-end text-primary">
          <p className="max-w-36 text-base font-bold leading-tight @lg:max-w-none @lg:text-lg">{title[lang]}</p>
          <p className="text-xs font-semibold @lg:text-sm">
            <bdi lang={other}>{title[other]}</bdi>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-x-6 gap-y-2.5 py-3">
        <div>
          <MetaLabel htmlFor="invoice-number">{label('invoiceNum')}</MetaLabel>
          <div dir="ltr" className="flex items-center gap-1 font-bold">
            <span aria-hidden>INV-</span>
            <Input
              id="invoice-number"
              value={number}
              aria-label={copy.sheet.number}
              inputMode="numeric"
              maxLength={6}
              className={cn(FIELD, 'w-17 font-bold')}
              onChange={(e) => onChange({ invoiceNumber: digitChars(e.target.value) })}
              onBlur={onNumberBlur}
            />
          </div>
        </div>
        <div>
          <MetaLabel>{label('issueDate')}</MetaLabel>
          <p className="flex h-9 min-w-24 items-center md:h-8">
            {issueDate ? <time dateTime={issueDate.toISOString()}>{formatDocDate(issueDate, lang)}</time> : null}
          </p>
        </div>
        {isStandard ? (
          // On a phone it would take a row of its own, so it waits behind a button there.
          <div className={cn(!show.dueDate && 'hidden @lg:block')}>
            <MetaLabel htmlFor="due-date">{label('dueDate')}</MetaLabel>
            <Input
              id="due-date"
              type="date"
              aria-label={copy.sheet.dueDate}
              value={draft.dueDate ?? ''}
              className={cn(FIELD, 'w-36', !draft.dueDate && EMPTY)}
              onChange={(e) => onChange({ dueDate: e.target.value })}
            />
          </div>
        ) : null}
        {show.supplyDate ? (
          <div>
            <MetaLabel htmlFor="supply-date">{label('supplyDate')}</MetaLabel>
            <Input
              {...field('supply-date', draft.supplyDate ?? '', 'supplyDate')}
              type="date"
              aria-label={copy.supplyDate}
              className={cn(FIELD, 'w-36', !draft.supplyDate && EMPTY)}
              onChange={(e) => onChange({ supplyDate: e.target.value })}
            />
            {error('supply-date', 'supplyDate', 'mt-1')}
          </div>
        ) : null}
      </div>
      {issueDate && supplyDateHint(draft.supplyDate, issueDate) ? (
        <p role="status" className="-mt-1 mb-3 text-xs text-[var(--qaftr-gold-ink)]">
          {copy.supplyAfterIssue}
        </p>
      ) : null}

      <div className="grid gap-2.5 @lg:grid-cols-2">
        <Party title={label('seller')}>
          {vatRow('seller-vat', 'sellerVat', copy.sellerVat)}
          {textRow('seller-address', 'sellerAddress', copy.sellerAddress, {
            placeholder: copy.sellerAddressPh,
            autoComplete: 'street-address',
            'aria-required': true,
          })}
        </Party>
        <Party title={label('buyer')}>
          {show.buyer ? (
            textRow('client-name', 'clientName', isStandard ? copy.clientName : copy.clientNameOptional, {
              'aria-required': isStandard,
            })
          ) : (
            <AddButton onClick={() => open('buyer', 'client-name')}>{copy.sheet.addBuyer}</AddButton>
          )}
          {isStandard ? (
            <>
              {vatRow('client-vat', 'clientVat', copy.clientVatRequired)}
              {textRow('client-address', 'clientAddress', copy.clientAddress, {
                placeholder: copy.clientAddressPh,
                'aria-required': true,
              })}
            </>
          ) : null}
        </Party>
      </div>

      <div
        aria-hidden
        className={cn(ROW, ROW_WIDE[type], 'mt-3 rounded-t-[4px] bg-primary px-2 py-1.5 text-[0.6875rem] leading-snug font-semibold text-white')}
      >
        <span className="hidden @lg:block">{label('desc', 'block')}</span>
        <span className="text-end">{label('qty', 'block')}</span>
        <span className="text-end">{label('unitPriceNet', 'block')}</span>
        {isStandard ? <span className="hidden text-end @lg:block">{label('vatAmount', 'block')}</span> : null}
        <span className="text-end">{label('grandTotal', 'block')}</span>
      </div>
      <ul>
        {draft.lineItems.map((item, index) => {
          const id = `invoice-line-${index}`
          const key = `lineItems.${index}`
          const name = copy.itemN(index + 1)
          const itemErrors = [
            error(`${id}-desc`, `${key}.description`) ?? (index === 0 ? error(`${id}-desc`, 'lineItems') : null),
            error(`${id}-qty`, `${key}.qty`),
            error(`${id}-price`, `${key}.unitPrice`),
          ].filter(Boolean)
          const amount = { dir: 'ltr', inputMode: 'decimal' } as const
          const amountClass = lang === 'ar' ? 'text-left' : 'text-right'
          const desc = field(`${id}-desc`, item.description, errors[`${key}.description`] || index > 0 ? `${key}.description` : 'lineItems')
          const qty = field(`${id}-qty`, item.qty, `${key}.qty`)
          const price = field(`${id}-price`, item.unitPrice, `${key}.unitPrice`)
          return (
            <li key={item.id} className={cn(ROW, ROW_WIDE[type], 'border-b border-border px-2 py-2 @lg:py-1.5')}>
              <Input
                {...desc}
                aria-label={`${name}: ${copy.itemDescription}`}
                placeholder={copy.sheet.itemPh}
                className={cn(desc.className, 'col-span-3 @lg:col-span-1')}
                onChange={(e) => onLineChange(item.id, { description: e.target.value })}
              />
              <Input
                {...qty}
                {...amount}
                aria-label={`${name}: ${copy.itemQty}`}
                className={cn(qty.className, amountClass)}
                onBlur={onLineBlur}
                onChange={(e) => onLineChange(item.id, { qty: amountChars(e.target.value) })}
              />
              <Input
                {...price}
                {...amount}
                aria-label={`${name}: ${copy.itemPrice}`}
                placeholder={money('0', lang)}
                className={cn(price.className, amountClass)}
                onBlur={onLineBlur}
                onChange={(e) => onLineChange(item.id, { unitPrice: amountChars(e.target.value) })}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || index !== draft.lineItems.length - 1) return
                  e.preventDefault()
                  addLine()
                }}
              />
              {isStandard ? (
                <span data-testid="line-vat" className="hidden h-8 items-center justify-end tabular-nums @lg:flex">
                  {money(lines[index]?.vatAmount ?? '0', lang)}
                </span>
              ) : null}
              <span data-testid="line-total" className="flex h-9 items-center justify-end font-semibold tabular-nums md:h-8">
                {money(lines[index]?.totalWithVat ?? '0', lang)}
              </span>
              {draft.lineItems.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`${copy.removeItem}: ${name}`}
                  className="col-start-4 row-start-1 size-9 text-muted-foreground md:size-8 @lg:col-start-auto @lg:row-start-auto"
                  onClick={() => removeLine(item.id, index)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              ) : null}
              {itemErrors.length ? <div className="col-span-full flex flex-wrap gap-x-4">{itemErrors.map((e, i) => <div key={i}>{e}</div>)}</div> : null}
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap gap-x-4 pt-1.5">
        <AddButton onClick={addLine}>{copy.addItem}</AddButton>
        {isStandard && !show.dueDate ? (
          <AddButton className="@lg:hidden" onClick={() => open('dueDate', 'due-date')}>
            {copy.sheet.addDueDate}
          </AddButton>
        ) : null}
        {show.supplyDate ? null : (
          <AddButton onClick={() => open('supplyDate', 'supply-date')}>{copy.sheet.addSupplyDate}</AddButton>
        )}
        {show.notes ? null : <AddButton onClick={() => open('notes', 'invoice-notes')}>{copy.sheet.addNote}</AddButton>}
      </div>

      <div className="mt-2 flex items-end justify-between gap-4">
        {qrPayload ? (
          <QrSvg payload={qrPayload} label={copy.qrLabel} className="size-22 shrink-0 @lg:size-24 text-[#0d1f19]" />
        ) : (
          <p className="flex size-22 shrink-0 @lg:size-24 items-center rounded-[4px] border border-dashed border-primary/45 p-1.5 text-center text-[0.6875rem] leading-snug text-muted-foreground">
            {copy.sheet.qrHint}
          </p>
        )}
        <dl className="w-full max-w-88">
          <TotalRow label={label('subtotal', 'block @lg:inline')} value={`${money(totals.subtotal, lang)} ${currency}`} />
          <TotalRow
            label={label('vat', 'block @lg:inline', vatRate)}
            value={`${money(totals.vatAmount, lang)} ${currency}`}
          />
          <TotalRow testId="sheet-total" grand label={label('grandTotal', 'block @lg:inline')} value={`${money(totals.total, lang)} ${currency}`} />
        </dl>
      </div>

      {show.notes ? (
        <div className="mt-3">
          <MetaLabel htmlFor="invoice-notes">{label('notes')}</MetaLabel>
          <Textarea
            id="invoice-notes"
            aria-label={copy.notes}
            value={draft.notes}
            className="min-h-14 resize-y px-2 py-1.5 text-base shadow-none md:text-[0.8125rem]"
            onChange={(e) => onChange({ notes: e.target.value })}
          />
        </div>
      ) : null}
    </div>
  )
}

function MetaLabel({ htmlFor, children }: { htmlFor?: string; children: React.ReactNode }) {
  const className = 'mb-0.5 block text-[0.6875rem] text-muted-foreground'
  return htmlFor ? (
    <label htmlFor={htmlFor} className={className}>
      {children}
    </label>
  ) : (
    <p className={className}>{children}</p>
  )
}

function Party({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-[4px] border border-border px-3 py-2">
      <p className="text-[0.6875rem] text-muted-foreground">{title}</p>
      {children}
    </div>
  )
}

function PartyRow({ id, label, error, children }: { id: string; label: string; error: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1">
      <label htmlFor={id} className="text-xs leading-tight text-muted-foreground">
        {label}
      </label>
      {children}
      {error ? <div className="col-start-2">{error}</div> : null}
    </div>
  )
}

function AddButton({ onClick, className, children }: { onClick: () => void; className?: string; children: React.ReactNode }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      className={cn('h-9 self-start px-1.5 text-[0.8125rem] text-primary md:h-8 has-[>svg]:px-1.5', className)}
    >
      <Plus className="size-3.5" aria-hidden />
      {children}
    </Button>
  )
}

function TotalRow({ label, value, grand, testId }: { label: React.ReactNode; value: string; grand?: boolean; testId?: string }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3 py-1', grand && 'mt-1 border-t-2 border-primary pt-2 text-sm font-bold @lg:text-[0.9375rem] text-primary')}>
      <dt className={grand ? undefined : 'text-muted-foreground'}>{label}</dt>
      <dd data-testid={testId} className="whitespace-nowrap tabular-nums">
        {value}
      </dd>
    </div>
  )
}
