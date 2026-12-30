import { ArrowUpRight, CircleAlert, CircleCheck, Clock3, FileCheck2, Users, Wallet } from 'lucide-react'
import { buyerStandardReadiness } from '@zatca/shared'
import type { PartyProfileInput } from '@zatca/shared'
import type { Stat } from '#/components/workspace/StatStrip'
import { formatMoney } from '#/lib/instant-invoice/copy'
import type { MarketingLang } from '#/lib/marketing/lang'
import { formatQty } from './document-display'
import { isIssued, monthSalesTotal } from './money-totals'

/** The figures in the cards above a list. The dashboard uses the invoice ones too, so they always agree. */

const sum = (docs: Array<{ total: string }>) => docs.reduce((total, doc) => total + (Number(doc.total) || 0), 0).toFixed(2)
const startOfMonth = (now: Date) => new Date(now.getFullYear(), now.getMonth(), 1)

type InvoiceRow = Parameters<typeof monthSalesTotal>[0][number]

export function invoiceStats(invoices: InvoiceRow[], lang: MarketingLang, now = new Date()): Record<'month' | 'unpaid' | 'overdue' | 'paid', Stat> {
  const ar = lang === 'ar'
  const qty = (docs: unknown[]) => formatQty(docs.length, lang)
  const month = invoices.filter((doc) => isIssued(doc) && new Date(doc.issueDate) >= startOfMonth(now))
  const overdue = invoices.filter((doc) => doc.status === 'overdue')
  const unpaid = invoices.filter((doc) => doc.status === 'unpaid' || doc.status === 'overdue')
  const paid = invoices.filter((doc) => doc.status === 'paid')
  return {
    month: {
      label: ar ? 'إجمالي هذا الشهر' : 'This month',
      // Credit notes reduce the month's sales; drafts are not sales yet.
      value: formatMoney(monthSalesTotal(invoices, now), lang),
      hint: ar ? `${qty(month)} فاتورة` : `${qty(month)} ${month.length === 1 ? 'invoice' : 'invoices'}`,
      icon: Wallet,
    },
    unpaid: {
      label: ar ? 'بانتظار التحصيل' : 'Awaiting collection',
      value: formatMoney(sum(unpaid), lang),
      hint: `${qty(unpaid)} ${ar ? 'غير مدفوعة' : 'unpaid'}`,
      icon: Clock3,
    },
    overdue: {
      label: ar ? 'متأخر' : 'Overdue',
      value: formatMoney(sum(overdue), lang),
      hint: `${qty(overdue)} ${ar ? 'متأخرة' : 'late'}`,
      icon: CircleAlert,
    },
    paid: {
      label: ar ? 'تم تحصيله' : 'Collected',
      value: formatMoney(sum(paid), lang),
      hint: `${qty(paid)} ${ar ? 'مدفوعة' : 'paid'}`,
      icon: ArrowUpRight,
    },
  }
}

export function quoteStats(quotes: Array<{ status: string; total: string; issueDate: Date | string }>, lang: MarketingLang, now = new Date()): Stat[] {
  const ar = lang === 'ar'
  const month = quotes.filter((quote) => quote.status !== 'draft' && new Date(quote.issueDate) >= startOfMonth(now))
  const stage = (status: string, label: string, hint: string, icon: Stat['icon']): Stat => {
    const found = quotes.filter((quote) => quote.status === status)
    return { label, value: formatMoney(sum(found), lang), hint: `${formatQty(found.length, lang)} ${hint}`, icon }
  }
  return [
    {
      label: ar ? 'إجمالي هذا الشهر' : 'This month',
      value: formatMoney(sum(month), lang),
      hint: ar ? `${formatQty(month.length, lang)} عرض سعر` : `${formatQty(month.length, lang)} ${month.length === 1 ? 'quote' : 'quotes'}`,
      icon: Wallet,
    },
    stage('pending', ar ? 'بانتظار الرد' : 'Awaiting reply', ar ? 'معلق' : 'pending', Clock3),
    stage('accepted', ar ? 'مقبول' : 'Accepted', ar ? 'مقبول' : 'accepted', CircleCheck),
    stage('converted', ar ? 'تحوّل إلى فواتير' : 'Converted to invoices', ar ? 'متحول' : 'converted', FileCheck2),
  ]
}

export function customerStats(clients: PartyProfileInput[], lang: MarketingLang): Stat[] {
  const ar = lang === 'ar'
  const ready = clients.filter((client) => buyerStandardReadiness(client).ready).length
  return [
    { label: ar ? 'العملاء' : 'Customers', value: formatQty(clients.length, lang), icon: Users },
    { label: ar ? 'جاهز لفواتير الشركات' : 'Ready for B2B invoices', value: formatQty(ready, lang), icon: CircleCheck },
    { label: ar ? 'تنقصه بيانات فواتير الشركات' : 'B2B details missing', value: formatQty(clients.length - ready, lang), icon: CircleAlert },
  ]
}
