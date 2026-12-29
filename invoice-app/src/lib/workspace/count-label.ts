import { toArabicIndic } from '#/lib/sa/format'
import type { MarketingLang } from '#/lib/marketing/lang'

type Kind = 'invoices' | 'quotes' | 'customers'

const EN: Record<Kind, { name: string; one: string; many: string }> = {
  invoices: { name: 'Invoices', one: 'invoice', many: 'invoices' },
  quotes: { name: 'Quotes', one: 'quote', many: 'quotes' },
  customers: { name: 'Customers', one: 'customer', many: 'customers' },
}

/** Arabic nouns change with the number: one, two, 3 to 10 (few), 11 and up (many). */
const AR: Record<Kind, { name: string; one: string; two: string; few: string; many: string; hundred: string }> = {
  invoices: { name: 'الفواتير', one: 'فاتورة واحدة', two: 'فاتورتان', few: 'فواتير', many: 'فاتورة', hundred: 'فاتورة' },
  quotes: { name: 'عروض الأسعار', one: 'عرض سعر واحد', two: 'عرضا سعر', few: 'عروض أسعار', many: 'عرض سعر', hundred: 'عرض سعر' },
  customers: { name: 'العملاء', one: 'عميل واحد', two: 'عميلان', few: 'عملاء', many: 'عميلًا', hundred: 'عميل' },
}

/** Header text of a list page: "3 invoices", or just "Invoices" when empty or loading. */
export function countLabel(kind: Kind, count: number | undefined, lang: MarketingLang): string {
  if (lang === 'en') {
    const word = EN[kind]
    return count ? `${count} ${count === 1 ? word.one : word.many}` : word.name
  }
  const word = AR[kind]
  if (!count) return word.name
  if (count === 1) return word.one
  if (count === 2) return word.two
  const rest = count % 100
  const noun = rest < 3 ? word.hundred : rest <= 10 ? word.few : word.many
  return `${toArabicIndic(String(count))} ${noun}`
}
