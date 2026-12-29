import { useMemo, useState } from 'react'
import QRCode from 'qrcode'
import {
  amountInArabicWords,
  amountInEnglishWords,
  computeDraftTotals,
  computeLineVat,
  createEmptyDraft,
  encodeZatcaQr,
  getSaudiInvoiceTitle,
} from '@zatca/shared'
import type { SaudiInvoiceType } from '@zatca/shared'
import { LABELS, displayCurrency } from '#/lib/instant-invoice/invoice-pdf'
import type { LabelKey } from '#/lib/instant-invoice/invoice-pdf'
import { getHomeContent } from '#/lib/marketing/home-content'
import type { MarketingLang } from '#/lib/marketing/lang'
import { formatDocDate, formatQty } from '#/lib/workspace/document-display'
import { cn } from '#/lib/utils'

/** Fixed, so the server and the browser render the same invoice. */
const ISSUED_AT = '2026-12-28T07:20:00.000Z'
const DUE_AT = '2027-01-27T07:20:00.000Z'
const SELLER_VAT = '300000000000003'
const BUYER_VAT = '310000000000003'
const LINES: Record<SaudiInvoiceType, Array<{ qty: string; unitPrice: string }>> = {
  standard: [{ qty: '4', unitPrice: '850' }, { qty: '1', unitPrice: '1200' }],
  simplified: [{ qty: '3', unitPrice: '120' }, { qty: '1', unitPrice: '180' }],
}

/** Example data run through the same totals, VAT and QR code as a real invoice. */
export function sampleInvoice(lang: MarketingLang, type: SaudiInvoiceType) {
  const { sample } = getHomeContent(lang)
  const lineItems = LINES[type].map((line, i) => ({ id: `sample-${i}`, description: sample.items[type][i]!, ...line }))
  const totals = computeDraftTotals({ ...createEmptyDraft(), invoiceType: type, lineItems })
  const qrPayload = encodeZatcaQr({
    sellerName: sample.seller.name,
    vatNumber: SELLER_VAT,
    timestamp: ISSUED_AT,
    invoiceTotal: Number(totals.total).toFixed(2),
    vatTotal: Number(totals.vatAmount).toFixed(2),
  })
  return { totals, lineVat: computeLineVat(totals.lineItems), qrPayload }
}

/** QR modules as one SVG path: works on the server and stays sharp at any size. */
function QrSvg({ payload, className }: { payload: string; className?: string }) {
  const { size, path } = useMemo(() => {
    const { modules } = QRCode.create(payload, { errorCorrectionLevel: 'M' })
    let d = ''
    for (let y = 0; y < modules.size; y++)
      for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) d += `M${x} ${y}h1v1h-1z`
    return { size: modules.size, path: d }
  }, [payload])
  return (
    <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={className} aria-hidden>
      <path d={path} fill="currentColor" />
    </svg>
  )
}

const money = (value: string, lang: MarketingLang) =>
  Number(value).toLocaleString(lang === 'en' ? 'en-SA' : 'ar-SA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * The bilingual invoice Qaftr prints, with a switch between the two Saudi
 * invoice types.
 */
export function SampleInvoice({ lang, className }: { lang: MarketingLang; className?: string }) {
  const { sample } = getHomeContent(lang)
  const [type, setType] = useState<SaudiInvoiceType>('standard')

  return (
    <div className={className}>
      <fieldset className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <legend className="float-start me-1 py-1.5 text-white/85">{sample.typeLabel}</legend>
        <span className="inline-flex rounded-md bg-white/10 p-0.5">
          {(['standard', 'simplified'] as const).map((option) => (
            <label
              key={option}
              className="cursor-pointer rounded-[6px] px-3 py-1.5 font-medium text-white transition-colors hover:bg-white/10 has-checked:bg-white has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white"
            >
              <input
                type="radio"
                name="sample-invoice-type"
                value={option}
                checked={type === option}
                onChange={() => setType(option)}
                className="sr-only"
              />
              {sample.types[option]}
            </label>
          ))}
        </span>
      </fieldset>
      <figure
        aria-label={sample.label}
        className="rounded-md bg-white text-foreground shadow-[0_1px_2px_rgba(6,38,28,0.2),0_24px_48px_-16px_rgba(3,24,17,0.55)]"
      >
        <InvoiceSheet lang={lang} type={type} />
      </figure>
    </div>
  )
}

function InvoiceSheet({ lang, type }: { lang: MarketingLang; type: SaudiInvoiceType }) {
  const { sample } = getHomeContent(lang)
  const other: MarketingLang = lang === 'ar' ? 'en' : 'ar'
  const { totals, lineVat, qrPayload } = useMemo(() => sampleInvoice(lang, type), [lang, type])
  const title = getSaudiInvoiceTitle(type)
  const isStandard = type === 'standard'
  const currency = displayCurrency('SAR', lang)
  const words = {
    ar: amountInArabicWords(totals.total, 'SAR'),
    en: amountInEnglishWords(totals.total, 'SAR'),
  }
  const label = (key: LabelKey, stack?: string) => (
    <>
      <span className={stack}>{LABELS[key][lang]}</span>{' '}
      <span className={cn('text-[0.92em] font-normal', stack)}>
        <bdi lang={other}>{LABELS[key][other]}</bdi>
      </span>
    </>
  )

  return (
    <div className="@container p-4 text-[0.8125rem] leading-normal sm:p-6">
      <div className="flex items-start justify-between gap-4 border-b-2 border-primary pb-3">
        <p className="text-base font-bold text-primary sm:text-lg">{sample.seller.name}</p>
        <div className="text-end">
          <p className="text-base font-bold text-primary sm:text-lg">{title[lang]}</p>
          <p className="text-sm font-semibold text-primary">
            <bdi lang={other}>{title[other]}</bdi>
          </p>
        </div>
      </div>

      <dl className="flex flex-wrap gap-x-7 gap-y-2 py-3">
        <Meta label={label('invoiceNum')} value={<bdi dir="ltr">INV-014</bdi>} strong />
        <Meta label={label('issueDate')} value={formatDocDate(ISSUED_AT, lang)} />
        {isStandard ? <Meta label={label('dueDate')} value={formatDocDate(DUE_AT, lang)} className="hidden @md:block" /> : null}
      </dl>

      <div className="grid gap-3 @md:grid-cols-2">
        <Party
          label={label('seller')}
          vat={label('vatNumber')}
          name={sample.seller.name}
          number={SELLER_VAT}
          address={sample.seller.address}
          className={isStandard ? 'hidden @md:block' : undefined}
        />
        {isStandard ? (
          <Party label={label('buyer')} vat={label('vatNumber')} name={sample.buyer.name} number={BUYER_VAT} address={sample.buyer.address} />
        ) : null}
      </div>

      <table className="mt-3 w-full border-collapse">
        <thead className="bg-primary text-start text-[0.6875rem] leading-snug text-white">
          <tr>
            <th className="px-2.5 py-2 text-start font-semibold">{label('desc', 'block')}</th>
            <th className="px-2 py-2 text-end font-semibold">{label('qty', 'block')}</th>
            <th className="hidden px-2 py-2 text-end font-semibold @md:table-cell">{label('unitPrice', 'block')}</th>
            {isStandard ? <th className="hidden px-2 py-2 text-end font-semibold @md:table-cell">{label('vatAmount', 'block')}</th> : null}
            <th className="px-2.5 py-2 text-end font-semibold">{label('grandTotal', 'block')}</th>
          </tr>
        </thead>
        <tbody>
          {totals.lineItems.map((item, i) => (
            <tr key={item.description} className="border-b border-border">
              <td className="px-2.5 py-2">{item.description}</td>
              <td className="px-2 py-2 text-end tabular-nums">{formatQty(item.qty, lang)}</td>
              <td className="hidden px-2 py-2 text-end tabular-nums @md:table-cell">{money(item.unitPrice, lang)}</td>
              {isStandard ? <td className="hidden px-2 py-2 text-end tabular-nums @md:table-cell">{money(lineVat[i]!.vatAmount, lang)}</td> : null}
              <td className="px-2.5 py-2 text-end font-semibold tabular-nums">{money(lineVat[i]!.totalWithVat, lang)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-3 flex items-end justify-between gap-4">
        <QrSvg payload={qrPayload} className="size-20 shrink-0 text-[#0d1f19] @md:size-26" />
        <dl className="w-full max-w-92">
          <Total label={label('subtotal', 'block @md:inline')} value={`${money(totals.subtotal, lang)} ${currency}`} />
          <Total label={label('vat', 'block @md:inline')} value={`${money(totals.vatAmount, lang)} ${currency}`} />
          <Total label={label('grandTotal', 'block @md:inline')} value={`${money(totals.total, lang)} ${currency}`} grand />
        </dl>
      </div>

      <div className="mt-3 hidden rounded-[4px] bg-background px-3 py-2 text-xs @md:block">
        <p className="font-semibold">{words[lang]}</p>
        <p className="text-muted-foreground">
          <bdi lang={other}>{words[other]}</bdi>
        </p>
      </div>
    </div>
  )
}

function Meta({ label, value, strong, className }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-[0.6875rem] text-muted-foreground">{label}</dt>
      <dd className={strong ? 'font-bold' : undefined}>{value}</dd>
    </div>
  )
}

function Party({ label, vat, name, number, address, className }: { label: React.ReactNode; vat: React.ReactNode; name: string; number: string; address: string; className?: string }) {
  return (
    <div className={cn('min-w-0 rounded-[4px] border border-border px-3 py-2', className)}>
      <p className="text-[0.6875rem] text-muted-foreground">{label}</p>
      <p className="font-bold">{name}</p>
      <p className="text-xs text-muted-foreground">
        {vat}: <bdi dir="ltr">{number}</bdi>
      </p>
      <p className="text-xs text-muted-foreground">{address}</p>
    </div>
  )
}

function Total({ label, value, grand }: { label: React.ReactNode; value: string; grand?: boolean }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3 py-1', grand && 'mt-1 border-t-2 border-primary pt-2 text-[0.9375rem] font-bold text-primary')}>
      <dt className={grand ? undefined : 'text-muted-foreground'}>{label}</dt>
      <dd className="whitespace-nowrap tabular-nums">{value}</dd>
    </div>
  )
}
