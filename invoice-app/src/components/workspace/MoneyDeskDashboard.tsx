import { Link } from '@tanstack/react-router'
import { documentNumber } from '#/lib/zatca/document-kind'
import { track } from '#/lib/analytics/track'
import {
  ArrowUpRight,
  Clock3,
  Users,
  Wallet,
} from 'lucide-react'
import type { MarketingLang } from '#/lib/marketing/lang'
import { formatMoney } from '#/lib/instant-invoice/copy'
import { formatDocDate, formatQty, isAwaitingPayment, whatsappMessage, whatsappUrl } from '#/lib/workspace/document-display'
import { documentBadge, isIssued, monthSalesTotal } from '#/lib/workspace/money-totals'
import { WhatsAppIcon } from '#/components/ui/whatsapp-icon'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { NewMenu, WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { cn } from '#/lib/utils'
import { StatStrip } from './StatStrip'
import type { Stat } from './StatStrip'
import { useMutation } from '@tanstack/react-query'
import { useTRPC } from '#/integrations/trpc/react'

type InvoiceSummary = {
  id: string
  seqNumber: number
  status: 'draft' | 'unpaid' | 'paid' | 'overdue'
  issueDate: Date
  dueDate: Date | null
  total: string
  clientName: string | null
  clientPhone?: string | null
  zatcaKind?: 'invoice' | 'credit-note' | 'debit-note' | null
  zatcaStatus: string
  zatcaTest: boolean
  /** Held for clearance: the customer may not have it yet, so nothing to remind about. */
  zatcaHold: boolean
}

type MoneyDeskDashboardProps = {
  lang: MarketingLang
  invoices: InvoiceSummary[]
  clientCount: number
}

export function MoneyDeskDashboard({ lang, invoices, clientCount }: MoneyDeskDashboardProps) {
  const isArabic = lang === 'ar'
  const now = new Date()
  const trpc = useTRPC()
  const logEventMutation = useMutation(trpc.invoices.logEvent.mutationOptions())

  const handleQuickReminder = (invoice: InvoiceSummary) => {
    const invoiceNum = documentNumber(invoice.seqNumber, invoice.zatcaKind)
    const formattedAmount = formatMoney(invoice.total, lang)
    const messageText = whatsappMessage({
      lang,
      name: invoice.clientName,
      number: invoiceNum,
      amount: formattedAmount,
      status: invoice.status,
      zatcaKind: invoice.zatcaKind,
    })

    // Open first: phones block a window that opens after waiting for the server.
    window.open(whatsappUrl(invoice.clientPhone, messageText), '_blank', 'noopener,noreferrer')
    logEventMutation.mutate({ invoiceId: invoice.id, type: 'reminder_sent', channel: 'whatsapp', notes: 'Shared on WhatsApp.' })
    track('whatsapp_share', { tool: 'workspace' })
  }

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

  const monthInvoices = invoices.filter((invoice) => isIssued(invoice) && invoice.issueDate >= monthStart)
  const unpaidInvoices = invoices.filter((invoice) => invoice.status === 'unpaid')
  const overdueInvoices = invoices.filter((invoice) => invoice.status === 'overdue')
  const paidInvoices = invoices.filter((invoice) => invoice.status === 'paid')
  const followUps = [...overdueInvoices, ...unpaidInvoices]
    .filter((invoice) => isAwaitingPayment(invoice) && (!invoice.dueDate || invoice.dueDate <= addDays(now, 3)))
    .slice(0, 6)
  const recentInvoices = [...invoices]
    .sort((a, b) => b.issueDate.getTime() - a.issueDate.getTime())
    .slice(0, 5)

  // Credit notes reduce the month's sales; drafts are not sales yet.
  const monthTotal = monthSalesTotal(invoices, now)
  const unpaidTotal = sumAmounts(
    invoices
      .filter((invoice) => invoice.status === 'unpaid' || invoice.status === 'overdue')
      .map((invoice) => invoice.total),
  )
  const paidTotal = sumAmounts(paidInvoices.map((invoice) => invoice.total))

  const copy = isArabic
    ? {
        overview: 'لوحة التحكم',
        followUps: 'المتابعة اليوم',
        recentInvoices: 'آخر الفواتير',
        invoice: 'الفاتورة',
        client: 'العميل',
        due: 'الاستحقاق',
        date: 'التاريخ',
        amount: 'المبلغ',
        status: 'الحالة',
        noFollowUps: 'لا توجد فواتير تحتاج متابعة الآن.',
        unnamed: 'بيع مباشر',
        notSet: 'غير محدد',
        metrics: {
          monthTotal: 'إجمالي هذا الشهر',
          unpaid: 'بانتظار التحصيل',
          paid: 'تم تحصيله',
          clients: 'العملاء',
          monthHint: `${formatQty(monthInvoices.length, lang)} فاتورة`,
          unpaidHint: `${formatQty(unpaidInvoices.length + overdueInvoices.length, lang)} غير مدفوعة`,
          paidHint: `${formatQty(paidInvoices.length, lang)} مدفوعة`,
          clientsHint: 'محفوظون',
        },
      }
    : {
        overview: 'Dashboard',
        followUps: 'Follow up today',
        recentInvoices: 'Recent invoices',
        invoice: 'Invoice',
        client: 'Customer',
        due: 'Due',
        date: 'Date',
        amount: 'Amount',
        status: 'Status',
        noFollowUps: 'Nothing needs follow-up right now.',
        unnamed: 'Walk-in sale',
        notSet: 'Not set',
        metrics: {
          monthTotal: 'This month',
          unpaid: 'Awaiting collection',
          paid: 'Collected',
          clients: 'Customers',
          monthHint: `${formatQty(monthInvoices.length, lang)} ${monthInvoices.length === 1 ? 'invoice' : 'invoices'}`,
          unpaidHint: `${formatQty(unpaidInvoices.length + overdueInvoices.length, lang)} unpaid`,
          paidHint: `${formatQty(paidInvoices.length, lang)} paid`,
          clientsHint: 'saved',
        },
      }

  const metrics: Stat[] = [
    {
      label: copy.metrics.monthTotal,
      value: formatMoney(monthTotal, lang),
      hint: copy.metrics.monthHint,
      icon: Wallet,
    },
    {
      label: copy.metrics.unpaid,
      value: formatMoney(unpaidTotal, lang),
      hint: copy.metrics.unpaidHint,
      icon: Clock3,
    },
    {
      label: copy.metrics.paid,
      value: formatMoney(paidTotal, lang),
      hint: copy.metrics.paidHint,
      icon: ArrowUpRight,
    },
    {
      label: copy.metrics.clients,
      value: formatQty(clientCount, lang),
      hint: copy.metrics.clientsHint,
      icon: Users,
    },
  ]

  return (
    <WorkspaceShell
      lang={lang}
      active="overview"
      title={copy.overview}
      actions={<NewMenu lang={lang} />}
    >
        <div className="flex flex-col gap-4 p-4 sm:p-6 lg:px-8">
          <StatStrip soft stats={metrics} />

          <section className="min-w-0">
            <SectionHeader title={copy.followUps} />
            {followUps.length ? (
              <InvoiceTable
                lang={lang}
                copy={copy}
                invoices={followUps}
                actionHeading={isArabic ? 'تذكير' : 'Follow up'}
                canRemind={(invoice) => !invoice.zatcaHold}
                onRemind={handleQuickReminder}
              />
            ) : (
              <>
                <p className="border-y border-border py-4 text-sm text-muted-foreground">{copy.noFollowUps}</p>
                {recentInvoices.length ? (
                  <>
                    <SectionHeader title={copy.recentInvoices} />
                    <InvoiceTable
                      lang={lang}
                      copy={copy}
                      invoices={recentInvoices}
                      dateField="issueDate"
                      actionHeading={isArabic ? 'تذكير' : 'Remind'}
                      canRemind={(invoice) => isAwaitingPayment(invoice) && !invoice.zatcaHold}
                      onRemind={handleQuickReminder}
                    />
                  </>
                ) : null}
              </>
            )}
          </section>
        </div>
    </WorkspaceShell>
  )
}

type TableProps = {
  lang: MarketingLang
  copy: Record<'invoice' | 'client' | 'due' | 'date' | 'amount' | 'status' | 'unnamed' | 'notSet', string>
  invoices: InvoiceSummary[]
  /** Follow-ups need the due date; recent invoices the day they were issued. */
  dateField?: 'dueDate' | 'issueDate'
  actionHeading: string
  canRemind: (invoice: InvoiceSummary) => boolean
  onRemind: (invoice: InvoiceSummary) => void
}

function InvoiceTable({ actionHeading, ...row }: TableProps) {
  const { copy } = row
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-y border-border text-xs font-medium text-muted-foreground">
          <tr>
            <th className="py-3 pe-5 text-start">{copy.invoice}</th>
            <th className="hidden px-5 py-3 text-start sm:table-cell">{copy.client}</th>
            <th className="hidden px-5 py-3 text-start sm:table-cell">{row.dateField === 'issueDate' ? copy.date : copy.due}</th>
            <th className="px-3 py-3 text-end sm:px-5">{copy.amount}</th>
            <th className="hidden px-5 py-3 text-start sm:table-cell">{copy.status}</th>
            <th className="py-3 ps-3 text-end sm:ps-5">{actionHeading}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border border-b border-border">
          {row.invoices.map((invoice) => (
            <InvoiceRow key={invoice.id} invoice={invoice} {...row} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function InvoiceRow({
  invoice,
  lang,
  copy,
  dateField = 'dueDate',
  canRemind,
  onRemind,
}: Omit<TableProps, 'invoices' | 'actionHeading'> & { invoice: InvoiceSummary }) {
  const remindLabel = lang === 'ar' ? 'تذكير عبر واتساب' : 'Remind on WhatsApp'
  const badge = documentBadge(invoice, lang)
  const customer = <bdi>{invoice.clientName ?? copy.unnamed}</bdi>
  const shownDate = invoice[dateField]
  const date = shownDate ? formatDocDate(shownDate, lang) : copy.notSet
  const status = (
    <Badge className={cn('border', badge.tone)} variant="outline">
      {badge.label}
    </Badge>
  )
  return (
    <tr className="hover:bg-background/50">
      <td className="py-4 pe-5">
        <Link
          to="/workspace/invoices/$id"
          params={{ id: invoice.id }}
          search={lang === 'en' ? { lang: 'en' } : {}}
          className="font-medium !text-primary hover:underline"
        >
          {documentNumber(invoice.seqNumber, invoice.zatcaKind)}
        </Link>
        <p className="mt-1 text-xs text-muted-foreground sm:hidden">
          {customer} · {date}
        </p>
      </td>
      <td className="hidden px-5 py-4 text-foreground sm:table-cell">{customer}</td>
      <td className="hidden whitespace-nowrap px-5 py-4 text-muted-foreground sm:table-cell">{date}</td>
      <td className="whitespace-nowrap px-3 py-4 text-end font-medium tabular-nums text-foreground sm:px-5">
        {formatMoney(invoice.total, lang)}
        <div className="mt-1 sm:hidden">{status}</div>
      </td>
      <td className="hidden px-5 py-4 sm:table-cell">{status}</td>
      <td className="py-4 ps-3 text-end sm:ps-5">
        {canRemind(invoice) ? (
          <Button type="button" size="icon-sm" variant="outline" aria-label={remindLabel} title={remindLabel} onClick={() => onRemind(invoice)}>
            <WhatsAppIcon className="size-5" />
          </Button>
        ) : (
          '—'
        )}
      </td>
    </tr>
  )
}

function SectionHeader({ title }: { title: string }) {
  return (
    <div className="flex h-12 items-center">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
    </div>
  )
}

function addDays(date: Date, days: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function sumAmounts(values: string[]): string {
  return values.reduce((total, value) => total + Number(value || 0), 0).toFixed(2)
}
