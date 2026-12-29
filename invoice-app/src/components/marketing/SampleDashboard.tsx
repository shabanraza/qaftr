import { Send } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { StatStrip } from '#/components/workspace/StatStrip'
import { getWorkspaceNav } from '#/components/workspace/workspace-nav'
import { formatMoney } from '#/lib/instant-invoice/copy'
import { getHomeContent } from '#/lib/marketing/home-content'
import type { MarketingLang } from '#/lib/marketing/lang'
import { cn } from '#/lib/utils'
import { formatDocDate, formatQty } from '#/lib/workspace/document-display'
import { documentBadge } from '#/lib/workspace/money-totals'

const INVOICES = [
  { number: 'INV-011', status: 'overdue', due: '2026-12-20T09:00:00Z', total: 5290 },
  { number: 'INV-012', status: 'unpaid', due: '2026-12-30T09:00:00Z', total: 2070 },
  { number: 'INV-014', status: 'unpaid', due: '2027-01-02T09:00:00Z', total: 3450 },
  { number: 'INV-013', status: 'paid', due: '2026-12-24T09:00:00Z', total: 8625 },
] as const

/**
 * The workspace dashboard with example invoices, built from the workspace's own
 * parts (navigation, figures, status colours). A picture for assistive tech:
 * nothing in it can be used.
 */
export function SampleDashboard({ lang, className }: { lang: MarketingLang; className?: string }) {
  const { window: w, customers, windowLabel } = getHomeContent(lang).features
  const remind = lang === 'ar' ? 'واتساب' : 'WhatsApp'
  const sum = (status: 'paid' | 'open' | 'all') =>
    INVOICES.filter((i) => status === 'all' || (status === 'paid') === (i.status === 'paid')).reduce((t, i) => t + i.total, 0)

  return (
    <div role="img" aria-label={windowLabel} className={cn('overflow-hidden rounded-md border border-border bg-card', className)}>
      <div className="flex" aria-hidden>
        <ul className="hidden w-44 shrink-0 flex-col gap-0.5 border-e border-border bg-background p-2 text-sm md:flex">
          {getWorkspaceNav(lang).map(({ id, label, icon: Icon }) => (
            <li
              key={id}
              className={cn('flex items-center gap-2.5 rounded-md px-2.5 py-2', id === 'home' ? 'bg-accent font-semibold text-primary' : 'text-foreground')}
            >
              <Icon className="size-4 shrink-0" />
              {label}
            </li>
          ))}
        </ul>
        <div className="min-w-0 flex-1 [&_[data-testid=stat-strip]_p:nth-child(2)]:!text-base sm:[&_[data-testid=stat-strip]_p:nth-child(2)]:!text-lg">
          <StatStrip
            stats={[
              { label: w.month, value: formatMoney(sum('all'), lang), hint: w.invoices(formatQty(INVOICES.length, lang)) },
              { label: w.awaiting, value: formatMoney(sum('open'), lang), hint: w.unpaid(formatQty(3, lang)) },
              { label: w.paid, value: formatMoney(sum('paid'), lang), hint: w.paidCount(formatQty(1, lang)) },
            ]}
          />
          <p className="px-4 pb-2.5 pt-3.5 text-sm font-semibold sm:px-5">{w.followUps}</p>
          <table className="w-full text-sm">
            <thead className="border-y border-border bg-background/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-start font-medium sm:px-5">{w.invoice}</th>
                <th className="hidden px-3 py-2 text-start font-medium sm:table-cell">{w.customer}</th>
                <th className="px-3 py-2 text-end font-medium">{w.amount}</th>
                <th className="hidden px-3 py-2 text-start font-medium sm:table-cell">{w.status}</th>
                <th className="px-4 py-2 sm:px-5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {INVOICES.filter((i) => i.status !== 'paid').map((invoice, i) => {
                const badge = documentBadge(invoice, lang)
                return (
                  <tr key={invoice.number}>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-primary sm:px-5">
                      <bdi dir="ltr">{invoice.number}</bdi>
                      <p className="mt-0.5 whitespace-normal text-xs font-normal text-muted-foreground sm:hidden">{customers[i]}</p>
                    </td>
                    <td className="hidden px-3 py-2.5 sm:table-cell">
                      {customers[i]}
                      <p className="text-xs text-muted-foreground">
                        {w.due} {formatDocDate(invoice.due, lang)}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-end font-medium tabular-nums">{formatMoney(invoice.total, lang)}</td>
                    <td className="hidden px-3 py-3 sm:table-cell">
                      <Badge variant="outline" className={cn('border', badge.tone)}>
                        {badge.label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-end sm:px-5">
                      <span className="inline-flex h-6 items-center gap-1.5 rounded-md bg-primary px-2 text-xs font-medium text-white">
                        <Send className="size-3" />
                        {remind}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
