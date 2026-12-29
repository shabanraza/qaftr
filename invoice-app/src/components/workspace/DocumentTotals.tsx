import { formatMoney } from '#/lib/instant-invoice/copy'
import type { MarketingLang } from '#/lib/marketing/lang'

const COPY = {
  ar: { subtotal: 'المجموع قبل الضريبة', vat: 'الضريبة 15%', total: 'الإجمالي شامل الضريبة' },
  en: { subtotal: 'Subtotal', vat: 'VAT 15%', total: 'Total incl. VAT' },
}

type Props = { lang: MarketingLang; subtotal: string; vatAmount: string; total: string }

/** Subtotal, VAT and total in the bottom bar; phones show the total only. */
export function DocumentTotals({ lang, subtotal, vatAmount, total }: Props) {
  const copy = COPY[lang]
  return (
    <dl className="flex items-baseline gap-x-4 xl:gap-x-5 text-sm" data-testid="invoice-totals">
      <div className="hidden gap-2 text-muted-foreground lg:flex">
        <dt>{copy.subtotal}</dt>
        <dd className="tabular-nums">{formatMoney(subtotal, lang)}</dd>
      </div>
      <div className="hidden gap-2 text-muted-foreground lg:flex">
        <dt>{copy.vat}</dt>
        <dd className="tabular-nums">{formatMoney(vatAmount, lang)}</dd>
      </div>
      <div className="flex flex-1 justify-between gap-2 text-base font-semibold">
        <dt>{copy.total}</dt>
        <dd className="tabular-nums">{formatMoney(total, lang)}</dd>
      </div>
    </dl>
  )
}
