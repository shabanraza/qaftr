import { useRef } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { priceDecimalsOk } from '@zatca/shared'
import { formatMoney, getInstantInvoiceCopy } from '#/lib/instant-invoice/copy'
import type { MarketingLang } from '#/lib/marketing/lang'
import { formatQty } from '#/lib/workspace/document-display'
import { computeEditorTotals } from '#/lib/workspace/invoice-editor'
import type { EditorLine, LineField } from '#/lib/workspace/invoice-editor'
import { newLine } from '#/lib/workspace/new-line'
import { amountChars } from '#/lib/workspace/number-input'
import { cn } from '#/lib/utils'

/**
 * One item per line where the form is wide enough (container query), two compact
 * lines on a phone.
 */
const ITEM_GRID =
  'grid grid-cols-[4.5rem_7rem_minmax(0,1fr)_2rem] gap-2 @2xl:grid-cols-[1.5rem_minmax(0,1fr)_5rem_8rem_9rem_2rem]'

const COPY = {
  ar: {
    items: 'البنود',
    description: 'الوصف',
    qty: 'الكمية',
    price: 'السعر',
    lineTotal: 'الإجمالي قبل الضريبة',
    descriptionPh: 'مثال: خدمات دعم تقني شهرية',
    qtyPh: '١',
    pricePh: '١٬٥٠٠٫٠٠',
    addLine: 'إضافة بند',
    removeLine: 'حذف البند',
  },
  en: {
    items: 'Items',
    description: 'Description',
    qty: 'Qty',
    price: 'Price',
    lineTotal: 'Total excl. VAT',
    descriptionPh: 'Monthly IT support services',
    qtyPh: '1',
    pricePh: '1,500.00',
    addLine: 'Add item',
    removeLine: 'Remove item',
  },
}

type Props = {
  lang: MarketingLang
  lines: EditorLine[]
  setLines: Dispatch<SetStateAction<EditorLine[]>>
  /** Fields to mark as wrong; leave out until the user has tried to save. */
  problemsOf?: (line: EditorLine) => LineField[]
  /** Called when a field is typed in. */
  onEdit: () => void
}

const isEmptyLine = (line: EditorLine) => !line.description.trim() && !line.unitPrice.trim() && ['', '1'].includes(line.qty.trim())

/** The item rows of an invoice or quote. Needs an `@container` around it. */
export function LineItemsEditor({ lang, lines, setLines, problemsOf, onEdit }: Props) {
  const copy = COPY[lang]
  const tableRef = useRef<HTMLDivElement>(null)

  function updateLine(id: string, patch: Partial<EditorLine>) {
    setLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...patch } : line)))
    onEdit()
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

  return (
    <section className="flex flex-col gap-2" ref={tableRef}>
      <h2 className="sr-only">{copy.items}</h2>
      <div className="border-y border-border">
        <div
          data-testid="item-columns"
          aria-hidden
          className={cn(
            ITEM_GRID,
            'border-b border-border py-1.5 text-xs font-medium text-muted-foreground',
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
            const computed = computeEditorTotals([line]).lineItems.at(0)
            const problems = problemsOf?.(line) ?? []
            const invalid = (field: LineField) => problems.includes(field) || undefined
            // Shown while typing: more digits never make it right.
            const tooFine = !priceDecimalsOk(line.unitPrice)
            return (
              <li key={line.id} className={cn(ITEM_GRID, 'items-center py-2 @2xl:py-1')}>
                <span className="hidden text-xs tabular-nums text-muted-foreground @2xl:block" aria-hidden>
                  {formatQty(index + 1, lang)}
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
                  aria-invalid={tooFine || invalid('unitPrice')}
                  aria-describedby={tooFine ? `${line.id}-price-error` : undefined}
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
                  disabled={lines.length === 1 && isEmptyLine(line)}
                  onClick={() => removeLine(line.id)}
                >
                  <Trash2 className="size-4" />
                </Button>
                {tooFine ? (
                  <p id={`${line.id}-price-error`} role="alert" className="col-span-full text-xs text-destructive">
                    {getInstantInvoiceCopy(lang).errors.LINE_PRICE_DECIMALS}
                  </p>
                ) : null}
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
  )
}
