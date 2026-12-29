/** How saved documents are shown and shared: dates, document type, WhatsApp. */
import { isNote } from '#/lib/zatca/document-kind'
import type { DocumentKind } from '#/lib/zatca/document-kind'
import { formatSaDate, todayInSaudi } from '#/lib/sa/format'
import type { MarketingLang } from '#/lib/marketing/lang'
import type { SaudiInvoiceType } from '@zatca/shared'

/** "10 Dec 2026" / "١٠ ديسمبر ٢٠٢٦": the Saudi calendar day, never 12/10/2026 or a Hijri date. */
export function formatDocDate(date: Date | string, lang: MarketingLang): string {
  return formatSaDate(todayInSaudi(new Date(date)), lang)
}

type TypedInvoice = {
  zatcaSubtype?: SaudiInvoiceType | null
  client?: { name: string; vatNumber?: string | null; idScheme?: string | null; idValue?: string | null } | null
}

/** The type sent to ZATCA, else the rule the editor uses: a business customer gets a tax invoice. */
export function savedInvoiceType({ zatcaSubtype, client }: TypedInvoice): SaudiInvoiceType {
  if (zatcaSubtype) return zatcaSubtype
  return client?.vatNumber?.trim() || (client?.idScheme && client.idValue?.trim()) ? 'standard' : 'simplified'
}

/** wa.me needs the country code; Saudi numbers are usually saved as 05XXXXXXXX. */
export function whatsappUrl(phone: string | null | undefined, text: string): string {
  const digits = (phone ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, '')
    .replace(/^00/, '')
  const number = /^0?5\d{8}$/.test(digits) ? `966${digits.replace(/^0/, '')}` : digits
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`
}

/** Only an issued, unpaid invoice is owed: never a draft, credit note or debit note. */
export function isAwaitingPayment(doc: { status: string; zatcaKind?: DocumentKind | null }): boolean {
  return !isNote(doc.zatcaKind) && (doc.status === 'unpaid' || doc.status === 'overdue')
}

export function whatsappMessage(p: {
  lang: MarketingLang
  name: string | null
  number: string
  amount: string
  status: string
  zatcaKind?: DocumentKind | null
}): string {
  const due = isAwaitingPayment(p)
  const paid = p.status === 'paid' && !isNote(p.zatcaKind)
  if (p.lang === 'ar') {
    const hello = p.name ? `مرحباً ${p.name}، ` : 'مرحباً، '
    if (!due && !paid) return `${hello}تفاصيل ${p.number} بمبلغ ${p.amount}.`
    return paid
      ? `${hello}تم سداد الفاتورة ${p.number} بمبلغ ${p.amount}. شكراً لكم.`
      : `${hello}نذكّركم بأن الفاتورة ${p.number} بمبلغ ${p.amount} بانتظار السداد.`
  }
  const hello = p.name ? `Hi ${p.name}, ` : 'Hello, '
  if (!due && !paid) return `${hello}here are the details of ${p.number} for ${p.amount}.`
  return paid
    ? `${hello}invoice ${p.number} for ${p.amount} is paid. Thank you.`
    : `${hello}a reminder that invoice ${p.number} for ${p.amount} is awaiting payment.`
}

/** A count or quantity, in the same digits as the amounts beside it. */
export function formatQty(value: number | string, lang: 'ar' | 'en'): string {
  return Number(value).toLocaleString(lang === 'ar' ? 'ar-SA' : 'en-SA', { maximumFractionDigits: 3 })
}
