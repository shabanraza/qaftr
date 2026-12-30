import { Fragment, useMemo } from 'react'
import { formatDocDate, formatQty } from '#/lib/workspace/document-display'
import { Download } from 'lucide-react'
import { documentNumber } from '#/lib/zatca/document-kind'
import { csvAmounts, documentBadge, groupByMonth, overallTotals as computeOverallTotals } from '#/lib/workspace/money-totals'
import { formatMoney } from '#/lib/instant-invoice/copy'
import { Button } from '#/components/ui/button'
import { Skeleton } from '#/components/ui/skeleton'
import { StatStrip } from './StatStrip'
import { WorkspaceEmpty } from './WorkspaceState'
import type { MarketingLang } from '#/lib/marketing/lang'

type PacketInvoice = Parameters<typeof documentBadge>[0] &
  Parameters<typeof csvAmounts>[0] & { seqNumber: number; zatcaKind?: string | null; issueDate: string | Date }

type Props = {
  lang: MarketingLang
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows come straight from the invoices table
  invoices: any[]
  isLoading: boolean
  /** Prefix of the downloaded CSV file name. */
  filePrefix?: string
}

/**
 * Monthly statements and CSV export. Used for a business's own invoices
 * (/workspace/accountant) and for a client's invoices (/workspace/firm/$id).
 */
export function AccountantPacketView({ lang, invoices, isLoading, filePrefix = 'Qaftr_Accountant_Packet' }: Props) {
  const isArabic = lang === 'ar'

  // Drafts are left out; credit notes count against sales and VAT (lib/workspace/money-totals).
  const monthlyGroups = useMemo(() => groupByMonth(invoices), [invoices])
  const overallTotals = useMemo(() => computeOverallTotals(invoices), [invoices])

  const handleExportCsv = (monthKey: string, monthInvoices: PacketInvoice[]) => {
    const headers = isArabic
      ? ['الرقم التسلسلي', 'تاريخ الإصدار', 'الإجمالي قبل الضريبة', 'قيمة الضريبة 15%', 'الإجمالي شامل الضريبة', 'الحالة']
      : ['Invoice Number', 'Issue Date', 'Subtotal', 'VAT Amount 15%', 'Total Amount', 'Status']

    const csvRows = monthInvoices.map((inv) => [
      documentNumber(inv.seqNumber, inv.zatcaKind),
      formatDocDate(inv.issueDate, lang),
      ...csvAmounts(inv),
      documentBadge(inv, lang).label,
    ])

    // Prepend UTF-8 BOM so Excel decodes Arabic text correctly
    const csvContent = '﻿' + [headers.join(','), ...csvRows.map((e) => e.map((val) => `"${val}"`).join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)

    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `${filePrefix}_${monthKey}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Format month name (e.g. 2026-06 -> يونيو 2026 or June 2026)
  const formatMonthName = (monthKey: string) => {
    const [yearStr, monthStr] = monthKey.split('-')
    const date = new Date(parseInt(yearStr!), parseInt(monthStr!) - 1, 1)
    return date.toLocaleDateString(isArabic ? 'ar-SA' : 'en-US', { month: 'long', year: 'numeric' })
  }

  const copy = isArabic
    ? {
        salesCount: 'عدد المبيعات',
        totalVat: 'إجمالي ضريبة المبيعات',
        totalSales: 'إجمالي المبيعات (شامل الضريبة)',
        month: 'الشهر',
        count: 'الفواتير',
        subtotal: 'الإجمالي قبل الضريبة',
        vat: 'قيمة الضريبة',
        total: 'الإجمالي شامل الضريبة',
        actions: 'تصدير البيانات',
        exportCsv: 'تصدير CSV',
        empty: 'لا توجد فواتير صادرة بعد. المسودات لا تُحتسب.',
      }
    : {
        salesCount: 'Sales count',
        totalVat: 'Total VAT collected',
        totalSales: 'Total sales (incl. VAT)',
        month: 'Month',
        count: 'Invoices',
        subtotal: 'Subtotal (excl. VAT)',
        vat: 'VAT Collected',
        total: 'Total (incl. VAT)',
        actions: 'Export',
        exportCsv: 'Export CSV',
        empty: 'No issued invoices yet. Drafts are not counted.',
      }

  if (isLoading) {
    return (
      <div aria-busy="true">
        <div className="grid grid-cols-2 gap-4 border-b border-border p-5 sm:grid-cols-3">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12 max-sm:col-span-2" />
        </div>
        <div className="space-y-2 p-5">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      </div>
    )
  }

  if (!monthlyGroups.length) return <WorkspaceEmpty text={copy.empty} />

  return (
    <div>
      <StatStrip
        stats={[
          { label: copy.salesCount, value: formatQty(overallTotals.salesCount, lang) },
          { label: copy.totalVat, value: formatMoney(overallTotals.totalVat, lang) },
          { label: copy.totalSales, value: formatMoney(overallTotals.totalSales, lang) },
        ]}
      />

      <table className="w-full text-sm">
        <thead className="border-b border-border bg-background/50 text-xs font-medium text-muted-foreground">
          <tr>
            <th className="px-5 py-3 text-start">{copy.month}</th>
            <th className="hidden px-5 py-3 text-end md:table-cell">{copy.count}</th>
            <th className="hidden px-5 py-3 text-end md:table-cell">{copy.subtotal}</th>
            <th className="hidden px-5 py-3 text-end md:table-cell">{copy.vat}</th>
            <th className="hidden px-5 py-3 text-end md:table-cell">{copy.total}</th>
            <th className="px-5 py-3 text-end">{copy.actions}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border border-b border-border">
          {monthlyGroups.map((group) => {
            const figures = [
              [copy.count, formatQty(group.count, lang)],
              [copy.subtotal, formatMoney(group.subtotal, lang)],
              [copy.vat, formatMoney(group.vatAmount, lang)],
              [copy.total, formatMoney(group.total, lang)],
            ] as const
            return (
              <tr key={group.monthKey} className="hover:bg-background/50">
                <td className="px-5 py-4 font-medium text-foreground">
                  {formatMonthName(group.monthKey)}
                  <dl data-testid="month-stack" className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs font-normal md:hidden">
                    {figures.map(([label, value]) => (
                      <Fragment key={label}>
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="text-end tabular-nums">{value}</dd>
                      </Fragment>
                    ))}
                  </dl>
                </td>
                {figures.map(([label, value]) => (
                  <td key={label} className="hidden whitespace-nowrap px-5 py-4 text-end tabular-nums text-foreground md:table-cell">
                    {value}
                  </td>
                ))}
                <td className="px-5 py-4 text-end align-top md:align-middle">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => handleExportCsv(group.monthKey, group.invoices as PacketInvoice[])}
                  >
                    <Download className="size-3.5" />
                    {copy.exportCsv}
                  </Button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
