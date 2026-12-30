import { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { documentNumber, isUnsent } from '#/lib/zatca/document-kind'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTRPC } from '#/integrations/trpc/react'
import { NewDocumentButton, WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { formatMoney } from '#/lib/instant-invoice/copy'
import { formatDocDate } from '#/lib/workspace/document-display'
import { DeleteDocumentButton } from '#/components/workspace/DeleteDocumentButton'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { WorkspaceEmpty, WorkspaceError } from '#/components/workspace/WorkspaceState'
import { ClickableRow, ListToolbar, noMatches } from '#/components/workspace/WorkspaceList'
import { matchesSearch } from '#/lib/workspace/list-search'
import { Skeleton } from '#/components/ui/skeleton'
import { cn } from '#/lib/utils'
import { STATUS_TONE } from '#/lib/workspace/status-tone'
import { zatcaBadge } from '#/lib/zatca/status-copy'
import { renderInvoiceStatus } from '#/lib/workspace/invoice-status'
import { documentBadge } from '#/lib/workspace/money-totals'
import { countLabel } from '#/lib/workspace/count-label'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'

export const Route = createFileRoute('/workspace/invoices/')({
  validateSearch: marketingSearchSchema,
  loader: async ({ context }) => {
    if (typeof window === 'undefined') return

    void context.queryClient.prefetchQuery(context.trpc.invoices.list.queryOptions())
    void context.queryClient.prefetchQuery(context.trpc.clients.list.queryOptions())
  },
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    return buildMarketingHead({
      title: lang === 'ar' ? 'الفواتير — قافتر' : 'Invoices — Qaftr',
      description:
        lang === 'ar'
          ? 'إدارة الفواتير المحفوظة داخل مكتب قافتر.'
          : 'Manage saved invoices inside the Qaftr workspace.',
      path: '/workspace/invoices',
      lang,
    })
  },
  component: WorkspaceInvoicesPage,
})

function ZatcaBadge({ invoice, lang, className }: { invoice: Parameters<typeof zatcaBadge>[0]; lang: 'ar' | 'en'; className: string }) {
  const badge = zatcaBadge(invoice, lang)
  return badge ? (
    <Badge className={cn('border', STATUS_TONE[badge.tone], className)} variant="outline">
      {badge.label}
    </Badge>
  ) : null
}

function WorkspaceInvoicesPage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const search = lang === 'en' ? { lang: 'en' as const } : {}

  const { data: invoices, isLoading, isError, refetch } = useQuery(trpc.invoices.list.queryOptions())
  const { data: clients } = useQuery(trpc.clients.list.queryOptions())
  const customerName = (clientId: string | null) =>
    (clientId && clients?.find((client) => client.id === clientId)?.name) || copy.walkIn
  const deleteMutation = useMutation({
    ...trpc.invoices.delete.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries(trpc.invoices.list.queryFilter())
      // Carries the highest deleted number, which the editor's next number uses.
      void queryClient.invalidateQueries(trpc.business.get.queryFilter())
    },
  })

  const copy =
    lang === 'ar'
      ? {
          invoice: 'الفاتورة',
          date: 'التاريخ',
          amount: 'المبلغ',
          status: 'الحالة',
          all: 'الكل',
          note: 'إشعارات',
          actions: 'إجراءات',
          empty: 'لا توجد فواتير محفوظة بعد.',
          emptyCta: 'أنشئ فاتورة',
          customer: 'العميل',
          walkIn: 'بيع مباشر',
        }
      : {
          invoice: 'Invoice',
          date: 'Date',
          amount: 'Amount',
          status: 'Status',
          all: 'All',
          note: 'Notes',
          actions: 'Actions',
          empty: 'No saved invoices yet.',
          emptyCta: 'Create invoice',
          customer: 'Customer',
          walkIn: 'Walk-in sale',
        }

  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const statusOf = (doc: { status: string; zatcaKind?: string | null }) => (doc.zatcaKind && doc.zatcaKind !== 'invoice' ? 'note' : doc.status)
  const found = (invoices ?? []).filter((doc) => matchesSearch(query, [documentNumber(doc.seqNumber, doc.zatcaKind), customerName(doc.clientId), doc.total]))
  const shown = found.filter((doc) => status === 'all' || statusOf(doc) === status)
  const statuses = ['all', 'draft', 'unpaid', 'overdue', 'paid', 'note']
    .map((id) => ({
      id,
      label: id === 'all' ? copy.all : id === 'note' ? copy.note : renderInvoiceStatus(id, lang),
      count: id === 'all' ? found.length : found.filter((doc) => statusOf(doc) === id).length,
    }))
    // Only what this business has; the chosen one stays so it can be undone.
    .filter((option) => option.id === 'all' || option.id === status || (invoices ?? []).some((doc) => statusOf(doc) === option.id))

  return (
    <WorkspaceShell
      lang={lang}
      active="invoices"
      title={countLabel('invoices', invoices?.length, lang)}
      actions={<NewDocumentButton kind="invoice" lang={lang} />}
    >
      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="mt-2 h-12 w-full rounded-md" />
          <Skeleton className="mt-2 h-12 w-full rounded-md" />
        </div>
      ) : isError && !invoices ? (
        <WorkspaceError lang={lang} onRetry={() => void refetch()} />
      ) : !invoices?.length ? (
        <WorkspaceEmpty text={copy.empty}>
          <Button asChild variant="outline" size="sm">
            <Link to="/workspace/new-invoice" search={search}>
              {copy.emptyCta}
            </Link>
          </Button>
        </WorkspaceEmpty>
      ) : (
        <>
        <ListToolbar lang={lang} search={query} onSearch={setQuery} statuses={statuses} status={status} onStatus={setStatus} />
        {!shown.length ? (
          <WorkspaceEmpty text={noMatches(lang)} />
        ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-background/50 text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3 text-start">{copy.invoice}</th>
                <th className="hidden px-5 py-3 text-start sm:table-cell">{copy.customer}</th>
                <th className="hidden px-5 py-3 text-start sm:table-cell">{copy.date}</th>
                <th className="px-3 py-3 text-end sm:px-5">{copy.amount}</th>
                <th className="hidden px-5 py-3 text-start sm:table-cell">{copy.status}</th>
                <th className="w-12 px-2 py-3">
                  <span className="sr-only">{copy.actions}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {shown.map((invoice) => (
                <ClickableRow
                  key={invoice.id}
                  onOpen={() => void navigate({ to: '/workspace/invoices/$id', params: { id: invoice.id }, search })}
                >
                  <td className="px-5 py-4">
                    <Link
                      to="/workspace/invoices/$id"
                      params={{ id: invoice.id }}
                      search={search}
                      className="font-medium !text-primary hover:underline"
                    >
                      {documentNumber(invoice.seqNumber, invoice.zatcaKind)}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground sm:hidden">
                      <bdi>{customerName(invoice.clientId)}</bdi> · {formatDocDate(invoice.issueDate, lang)}
                    </p>
                  </td>
                  <td className="hidden px-5 py-4 text-foreground sm:table-cell"><bdi>{customerName(invoice.clientId)}</bdi></td>
                  <td className="hidden whitespace-nowrap px-5 py-4 text-muted-foreground sm:table-cell">
                    {formatDocDate(invoice.issueDate, lang)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-4 text-end font-medium tabular-nums text-foreground sm:px-5">
                    {formatMoney(invoice.total, lang)}
                    <div className="mt-1 sm:hidden">
                      <Badge className={cn('border', documentBadge(invoice, lang).tone)} variant="outline">
                        {documentBadge(invoice, lang).label}
                      </Badge>
                      <ZatcaBadge invoice={invoice} lang={lang} className="ms-1 mt-1" />
                    </div>
                  </td>
                  <td className="hidden px-5 py-4 sm:table-cell">
                    <Badge className={cn('border', documentBadge(invoice, lang).tone)} variant="outline">
                      {documentBadge(invoice, lang).label}
                    </Badge>
                    <ZatcaBadge invoice={invoice} lang={lang} className="ms-1" />
                  </td>
                  <td className="px-2 py-3 text-end">
                    {/* Documents sent to ZATCA are locked; they are corrected with a note. */}
                    {isUnsent(invoice.zatcaStatus) ? (
                      <DeleteDocumentButton
                        lang={lang}
                        name={documentNumber(invoice.seqNumber, invoice.zatcaKind)}
                        onDelete={() => deleteMutation.mutateAsync({ id: invoice.id })}
                      />
                    ) : null}
                  </td>
                </ClickableRow>
              ))}
            </tbody>
          </table>
        </div>
        )}
        </>
      )}
    </WorkspaceShell>
  )
}
