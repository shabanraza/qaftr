import { Badge } from '#/components/ui/badge'
import { formatMoney } from '#/lib/instant-invoice/copy'
import type { MarketingLang } from '#/lib/marketing/lang'
import { cn } from '#/lib/utils'
import { formatDocDate, formatQty } from '#/lib/workspace/document-display'

type Party = {
  name: string
  vatNumber?: string | null
  address?: string | null
  email?: string | null
  phone?: string | null
}

const TEXT = {
  ar: {
    seller: 'البائع',
    customer: 'العميل',
    issued: 'تاريخ الإصدار',
    entered: 'التاريخ الذي أدخلته',
    vatNumber: 'الرقم الضريبي',
    description: 'الوصف',
    qty: 'الكمية',
    price: 'السعر',
    lineTotal: 'الإجمالي قبل الضريبة',
    subtotal: 'الإجمالي قبل الضريبة',
    vat: 'ضريبة ١٥٪',
    total: 'الإجمالي',
    poNumber: 'رقم أمر الشراء',
    notes: 'ملاحظات',
  },
  en: {
    seller: 'Seller',
    customer: 'Customer',
    issued: 'Issue date',
    entered: 'Date you entered',
    vatNumber: 'VAT',
    description: 'Description',
    qty: 'Qty',
    price: 'Price',
    lineTotal: 'Total excl. VAT',
    subtotal: 'Subtotal',
    vat: 'VAT 15%',
    total: 'Total',
    poNumber: 'PO number',
    notes: 'Notes',
  },
}

/** The body of a saved invoice or quote; extra sections go in `children`. */
export function DocumentView({
  lang,
  status,
  type,
  reference,
  seller,
  customer,
  issueDate,
  enteredDate = null,
  secondDate,
  poNumber,
  total,
  items,
  subtotal,
  vatAmount,
  notes,
  children,
}: {
  lang: MarketingLang
  status: { label: string; tone?: string } | null
  type: string
  /** E.g. the invoice a credit note corrects. */
  reference?: React.ReactNode
  seller: Party
  customer: Party
  issueDate: Date | string
  /** The user's own date, when the e-invoice carries another: Reports go by this one. */
  enteredDate?: Date | string | null
  secondDate?: { label: string; value: Date | string } | null
  poNumber?: string | null
  total: string
  items: Array<{ id: string; description: string; qty: string; unitPrice: string; lineTotal: string }>
  subtotal: string
  vatAmount: string
  notes?: string | null
  children?: React.ReactNode
}) {
  const t = TEXT[lang]
  return (
    <>
      <div className="border-b border-border p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {status ? (
              <Badge className={cn('border', status.tone)} variant="outline">
                {status.label}
              </Badge>
            ) : null}
            <p className="text-sm font-medium text-muted-foreground">{type}</p>
          </div>
          <p className="ms-auto text-2xl font-semibold tabular-nums text-foreground" data-testid="document-total">
            {formatMoney(total, lang)}
          </p>
        </div>
        {reference ? <p className="mt-1 text-sm text-muted-foreground">{reference}</p> : null}
        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm lg:grid-cols-4">
          <PartyBlock label={t.seller} party={seller} vatLabel={t.vatNumber} />
          <PartyBlock label={t.customer} party={customer} vatLabel={t.vatNumber} />
          <DateBlock label={t.issued} value={formatDocDate(issueDate, lang)} />
          {enteredDate ? <DateBlock label={t.entered} value={formatDocDate(enteredDate, lang)} /> : null}
          {secondDate ? <DateBlock label={secondDate.label} value={formatDocDate(secondDate.value, lang)} /> : null}
          {poNumber ? <DateBlock label={t.poNumber} value={poNumber} /> : null}
        </dl>
      </div>

      <table className="w-full text-sm">
        <thead className="border-b border-border bg-background/50 text-xs font-medium text-muted-foreground">
          <tr>
            <th className="px-5 py-3 text-start">{t.description}</th>
            <th className="hidden px-5 py-3 text-end sm:table-cell">{t.qty}</th>
            <th className="hidden px-5 py-3 text-end sm:table-cell">{t.price}</th>
            <th className="px-5 py-3 text-end">{t.lineTotal}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border border-b border-border">
          {items.map((item) => (
            <tr key={item.id}>
              <td className="px-5 py-4 text-foreground [overflow-wrap:anywhere]">
                <bdi>{item.description}</bdi>
                <p className="mt-1 text-xs tabular-nums text-muted-foreground sm:hidden">
                  {formatQty(item.qty, lang)} × {formatMoney(item.unitPrice, lang, '')}
                </p>
              </td>
              <td className="hidden px-5 py-4 text-end tabular-nums text-muted-foreground sm:table-cell">
                {formatQty(item.qty, lang)}
              </td>
              <td className="hidden whitespace-nowrap px-5 py-4 text-end tabular-nums text-muted-foreground sm:table-cell">
                {formatMoney(item.unitPrice, lang, '')}
              </td>
              <td className="whitespace-nowrap px-5 py-4 text-end font-medium tabular-nums text-foreground">
                {formatMoney(item.lineTotal, lang, '')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="ms-auto w-full space-y-2 px-5 py-4 text-sm sm:max-w-xs">
        <TotalRow label={t.subtotal} value={formatMoney(subtotal, lang)} />
        <TotalRow label={t.vat} value={formatMoney(vatAmount, lang)} />
        <TotalRow label={t.total} value={formatMoney(total, lang)} strong />
      </dl>

      {notes ? (
        <section className="border-t border-border p-5">
          <h2 className="text-sm font-semibold text-foreground">{t.notes}</h2>
          <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground" dir="auto">
            {notes}
          </p>
        </section>
      ) : null}

      {children}
    </>
  )
}

function PartyBlock({ label, party, vatLabel }: { label: string; party: Party; vatLabel: string }) {
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-medium text-foreground">
        <bdi>{party.name}</bdi>
      </dd>
      {party.vatNumber ? (
        <dd className="text-xs text-muted-foreground">
          {vatLabel}: <bdi>{party.vatNumber}</bdi>
        </dd>
      ) : null}
      {[party.address, party.email, party.phone].map((line, i) =>
        line ? (
          <dd key={i} className="text-xs text-muted-foreground">
            <bdi>{line}</bdi>
          </dd>
        ) : null,
      )}
    </div>
  )
}

function DateBlock({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-foreground">{value}</dd>
    </div>
  )
}

function TotalRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex items-center justify-between gap-4', strong && 'border-t border-border pt-2 font-semibold')}>
      <dt className={strong ? 'text-foreground' : 'text-muted-foreground'}>{label}</dt>
      <dd className="tabular-nums text-foreground">{value}</dd>
    </div>
  )
}
