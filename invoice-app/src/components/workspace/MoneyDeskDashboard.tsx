import { Link } from '@tanstack/react-router'
import { documentNumber } from '#/lib/zatca/document-kind'
import { track } from '#/lib/analytics/track'
import {
  ArrowUpRight,
  Clock3,
  Users,
  Wallet,
  Send,
} from 'lucide-react'
import type { MarketingLang } from '#/lib/marketing/lang'
import { formatMoney } from '#/lib/instant-invoice/copy'
import { formatDocDate, isAwaitingPayment, whatsappMessage, whatsappUrl } from '#/lib/workspace/document-display'
import { documentBadge, monthSalesTotal } from '#/lib/workspace/money-totals'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { cn } from '#/lib/utils'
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
}

type MoneyDeskDashboardProps = {
  lang: MarketingLang
  invoices: InvoiceSummary[]
  clientCount: number
}

type MetricItem = {
  label: string
  value: string
  hint: string
  icon: React.ComponentType<{ className?: string }>
  accent?: 'gold' | 'sage'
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

  const monthInvoices = invoices.filter((invoice) => invoice.issueDate >= monthStart)
  const unpaidInvoices = invoices.filter((invoice) => invoice.status === 'unpaid')
  const overdueInvoices = invoices.filter((invoice) => invoice.status === 'overdue')
  const paidInvoices = invoices.filter((invoice) => invoice.status === 'paid')
  const followUps = [...overdueInvoices, ...unpaidInvoices]
    .filter((invoice) => !invoice.dueDate || invoice.dueDate <= addDays(now, 3))
    .slice(0, 6)
  const recentInvoices = [...invoices]
    .sort((a, b) => b.issueDate.getTime() - a.issueDate.getTime())
    .slice(0, 5)

  // Credit notes reduce the month's sales.
  const monthTotal = monthSalesTotal(invoices, now)
  const unpaidTotal = sumAmounts(
    invoices
      .filter((invoice) => invoice.status === 'unpaid' || invoice.status === 'overdue')
      .map((invoice) => invoice.total),
  )
  const paidTotal = sumAmounts(paidInvoices.map((invoice) => invoice.total))

  const copy = isArabic
    ? {
        title: 'مكتب المال',
        subtitle: 'الفواتير، العملاء، والتحصيل في لوحة واحدة.',
        overview: 'نظرة عامة',
        followUps: 'المتابعة اليوم',
        recentInvoices: 'آخر الفواتير',
        invoice: 'الفاتورة',
        client: 'العميل',
        date: 'التاريخ',
        due: 'الاستحقاق',
        amount: 'المبلغ',
        status: 'الحالة',
        noFollowUps: 'لا توجد فواتير تحتاج متابعة الآن.',
        unnamed: 'بيع مباشر',
        metrics: {
          monthTotal: 'إجمالي هذا الشهر',
          unpaid: 'بانتظار التحصيل',
          paid: 'تم تحصيله',
          clients: 'العملاء',
          monthHint: `${monthInvoices.length} فاتورة`,
          unpaidHint: `${unpaidInvoices.length + overdueInvoices.length} غير مدفوعة`,
          paidHint: `${paidInvoices.length} مدفوعة`,
          clientsHint: 'محفوظون',
        },
      }
    : {
        title: 'Money desk',
        subtitle: 'Invoices, customers, and collections in one workspace.',
        overview: 'Overview',
        followUps: 'Follow up today',
        recentInvoices: 'Recent invoices',
        invoice: 'Invoice',
        client: 'Customer',
        date: 'Date',
        due: 'Due',
        amount: 'Amount',
        status: 'Status',
        noFollowUps: 'Nothing needs follow-up right now.',
        unnamed: 'Walk-in sale',
        metrics: {
          monthTotal: 'This month',
          unpaid: 'Awaiting collection',
          paid: 'Collected',
          clients: 'Customers',
          monthHint: `${monthInvoices.length} ${monthInvoices.length === 1 ? 'invoice' : 'invoices'}`,
          unpaidHint: `${unpaidInvoices.length + overdueInvoices.length} unpaid`,
          paidHint: `${paidInvoices.length} paid`,
          clientsHint: 'saved',
        },
      }

  const metrics: MetricItem[] = [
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
      accent: 'gold',
    },
    {
      label: copy.metrics.paid,
      value: formatMoney(paidTotal, lang),
      hint: copy.metrics.paidHint,
      icon: ArrowUpRight,
      accent: 'sage',
    },
    {
      label: copy.metrics.clients,
      value: String(clientCount),
      hint: copy.metrics.clientsHint,
      icon: Users,
    },
  ]

  return (
    <WorkspaceShell
      lang={lang}
      active="overview"
      title={copy.overview}
    >
          <section className="grid grid-cols-2 border-b border-border xl:grid-cols-4">
            {metrics.map((metric, index) => (
              <MetricCell key={metric.label} metric={metric} index={index} />
            ))}
          </section>

          <section className="block">
            <div className="min-w-0">
              <SectionHeader title={copy.followUps} />
              {followUps.length ? (
                <div className="relative overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-border bg-background/50 text-xs font-medium text-muted-foreground">
                      <tr>
                        <th className="px-5 py-3 text-start">{copy.client}</th>
                        <th className="hidden px-5 py-3 text-start sm:table-cell">{copy.due}</th>
                        <th className="px-5 py-3 text-start">{copy.amount}</th>
                        <th className="hidden px-5 py-3 text-start sm:table-cell">{copy.status}</th>
                        <th className="px-5 py-3 text-start">{isArabic ? 'تذكير' : 'Follow up'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {followUps.map((invoice) => (
                        <tr key={invoice.id} className="hover:bg-background/50">
                          <td className="px-5 py-4">
                            <Link
                              to="/workspace/invoices/$id"
                              params={{ id: invoice.id }}
                              search={lang === 'en' ? { lang: 'en' } : {}}
                              className="font-medium !text-primary hover:underline"
                            >
                              {documentNumber(invoice.seqNumber, invoice.zatcaKind)}
                            </Link>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {invoice.clientName ?? copy.unnamed}
                            </p>
                          </td>
                          <td className="hidden px-5 py-4 text-muted-foreground sm:table-cell">
                            {invoice.dueDate
                              ? formatDocDate(invoice.dueDate, lang)
                              : isArabic
                                ? 'غير محدد'
                                : 'Not set'}
                          </td>
                          <td className="px-5 py-4 font-medium tabular-nums text-foreground">
                            {formatMoney(invoice.total, lang)}
                          </td>
                          <td className="hidden px-5 py-4 sm:table-cell">
                            <Badge className={cn('border', documentBadge(invoice, lang).tone)} variant="outline">
                              {documentBadge(invoice, lang).label}
                            </Badge>
                          </td>
                          <td className="px-5 py-4">
                            <Button
                              type="button"
                              size="xs"
                              className="gap-1.5 qaftr-btn-primary"
                              onClick={() => handleQuickReminder(invoice)}
                            >
                              <Send className="size-3" />
                              {isArabic ? 'واتساب' : 'WhatsApp'}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div>
                  <p className="border-b border-border px-5 py-4 text-sm text-muted-foreground">
                    {copy.noFollowUps}
                  </p>
                  {recentInvoices.length ? (
                    <>
                      <SectionHeader title={copy.recentInvoices} />
                      <div className="relative overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="border-y border-border bg-background/50 text-xs font-medium text-muted-foreground">
                            <tr>
                              <th className="px-5 py-3 text-start">{copy.invoice}</th>
                              <th className="hidden px-5 py-3 text-start sm:table-cell">{copy.client}</th>
                              <th className="hidden px-5 py-3 text-start sm:table-cell">{copy.date}</th>
                              <th className="px-5 py-3 text-start">{copy.amount}</th>
                              <th className="hidden px-5 py-3 text-start sm:table-cell">{copy.status}</th>
                              <th className="px-5 py-3 text-start">{isArabic ? 'تذكير' : 'Remind'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {recentInvoices.map((invoice) => (
                              <tr key={invoice.id} className="hover:bg-background/50">
                                <td className="px-5 py-4">
                                  <Link
                                    to="/workspace/invoices/$id"
                                    params={{ id: invoice.id }}
                                    search={lang === 'en' ? { lang: 'en' } : {}}
                                    className="font-medium !text-primary hover:underline"
                                  >
                                    {documentNumber(invoice.seqNumber, invoice.zatcaKind)}
                                  </Link>
                                </td>
                                <td className="hidden px-5 py-4 text-muted-foreground sm:table-cell">
                                  {invoice.clientName ?? copy.unnamed}
                                </td>
                                <td className="hidden px-5 py-4 text-muted-foreground sm:table-cell">
                                  {formatDocDate(invoice.issueDate, lang)}
                                </td>
                                <td className="px-5 py-4 font-medium tabular-nums text-foreground">
                                  {formatMoney(invoice.total, lang)}
                                </td>
                                <td className="hidden px-5 py-4 sm:table-cell">
                                  <Badge className={cn('border', documentBadge(invoice, lang).tone)} variant="outline">
                                    {documentBadge(invoice, lang).label}
                                  </Badge>
                                </td>
                                <td className="px-5 py-4">
                                  {isAwaitingPayment(invoice) ? (
                                    <Button
                                      type="button"
                                      size="xs"
                                      className="gap-1.5 qaftr-btn-primary"
                                      onClick={() => handleQuickReminder(invoice)}
                                    >
                                      <Send className="size-3" />
                                      {isArabic ? 'تذكير' : 'Remind'}
                                    </Button>
                                  ) : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : null}
                </div>
              )}
            </div>
          </section>
    </WorkspaceShell>
  )
}

function MetricCell({ metric, index }: { metric: MetricItem; index: number }) {
  const Icon = metric.icon

  return (
    <div className={cn(
        'min-w-0 border-border p-4 sm:min-h-28 sm:p-5 xl:border-b-0',
        index < 2 && 'border-b',
        index % 2 === 0 && 'border-e',
        index === 1 && 'xl:border-e',
      )}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted-foreground">{metric.label}</p>
          <p className="mt-2 truncate text-lg font-semibold sm:text-2xl tabular-nums text-foreground">{metric.value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{metric.hint}</p>
        </div>
        <span
          className={cn(
            'hidden size-9 shrink-0 items-center sm:flex justify-center rounded-md bg-background text-primary ring-1 ring-border',
            metric.accent === 'gold' && 'bg-[var(--qaftr-gold)]/10 text-primary',
            metric.accent === 'sage' && 'bg-[var(--qaftr-sage)]/20 text-primary',
          )}
        >
          <Icon className="size-4" />
        </span>
      </div>
    </div>
  )
}

function SectionHeader({ title }: { title: string }) {
  return (
    <div className="flex h-14 items-center px-5">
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
