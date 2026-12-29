import { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTRPC } from '#/integrations/trpc/react'
import { WorkspaceShell } from '#/components/workspace/WorkspaceShell'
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
import { countLabel } from '#/lib/workspace/count-label'
import { Plus } from 'lucide-react'
import { quoteStatusTone, renderQuoteStatus } from '#/lib/workspace/quote-status'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'

export const Route = createFileRoute('/workspace/quotes/')({
  validateSearch: marketingSearchSchema,
  loader: async ({ context }) => {
    if (typeof window === 'undefined') return

    void context.queryClient.prefetchQuery(context.trpc.quotes.list.queryOptions())
    void context.queryClient.prefetchQuery(context.trpc.clients.list.queryOptions())
  },
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    return buildMarketingHead({
      title: lang === 'ar' ? 'عروض الأسعار — قافتر' : 'Quotes — Qaftr',
      description:
        lang === 'ar'
          ? 'إدارة العروض السعرية المحفوظة داخل مكتب قافتر.'
          : 'Manage saved quotes inside the Qaftr workspace.',
      path: '/workspace/quotes',
      lang,
    })
  },
  component: WorkspaceQuotesPage,
})

function WorkspaceQuotesPage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const search = lang === 'en' ? { lang: 'en' as const } : {}

  const { data: quotes, isLoading, isError, refetch } = useQuery(trpc.quotes.list.queryOptions())
  const { data: clients } = useQuery(trpc.clients.list.queryOptions())
  const customerName = (clientId: string | null) =>
    (clientId && clients?.find((client) => client.id === clientId)?.name) || copy.walkIn
  const deleteMutation = useMutation({
    ...trpc.quotes.delete.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries(trpc.quotes.list.queryFilter())
    },
  })

  const copy =
    lang === 'ar'
      ? {
          new: 'عرض سعر جديد',
          quote: 'عرض السعر',
          date: 'التاريخ',
          amount: 'المبلغ',
          status: 'الحالة',
          all: 'الكل',
          actions: 'إجراءات',
          empty: 'لا توجد عروض أسعار محفوظة بعد.',
          emptyCta: 'أنشئ عرض سعر',
          customer: 'العميل',
          walkIn: 'بيع مباشر',
        }
      : {
          new: 'New quote',
          quote: 'Quote',
          date: 'Date',
          amount: 'Amount',
          status: 'Status',
          all: 'All',
          actions: 'Actions',
          empty: 'No saved quotes yet.',
          emptyCta: 'Create quote',
          customer: 'Customer',
          walkIn: 'Walk-in sale',
        }

  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const statusOf = (doc: { status: string }) => doc.status
  const found = (quotes ?? []).filter((doc) => matchesSearch(query, [`QTE-${String(doc.seqNumber).padStart(3, '0')}`, customerName(doc.clientId), doc.total]))
  const shown = found.filter((doc) => status === 'all' || statusOf(doc) === status)
  const statuses = ['all', 'draft', 'pending', 'accepted', 'rejected', 'converted']
    .map((id) => ({
      id,
      label: id === 'all' ? copy.all : renderQuoteStatus(id, lang),
      count: id === 'all' ? found.length : found.filter((doc) => statusOf(doc) === id).length,
    }))
    // Only what this business has; the chosen one stays so it can be undone.
    .filter((option) => option.id === 'all' || option.id === status || (quotes ?? []).some((doc) => statusOf(doc) === option.id))

  return (
    <WorkspaceShell
      lang={lang}
      active="quotes"
      title={countLabel('quotes', quotes?.length, lang)}
      actions={
        <Button asChild size="sm" className="qaftr-btn-primary">
          <Link to="/workspace/quotes/new" search={search}>
            <Plus className="size-3.5" />
            {copy.new}
          </Link>
        </Button>
      }
    >
      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="mt-2 h-12 w-full rounded-md" />
          <Skeleton className="mt-2 h-12 w-full rounded-md" />
        </div>
      ) : isError && !quotes ? (
        <WorkspaceError lang={lang} onRetry={() => void refetch()} />
      ) : !quotes?.length ? (
        <WorkspaceEmpty text={copy.empty}>
          <Button asChild variant="outline" size="sm">
            <Link to="/workspace/quotes/new" search={search}>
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
                <th className="px-5 py-3 text-start">{copy.quote}</th>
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
              {shown.map((quote) => (
                <ClickableRow
                  key={quote.id}
                  onOpen={() => void navigate({ to: '/workspace/quotes/$id', params: { id: quote.id }, search })}
                >
                  <td className="px-5 py-4">
                    <Link
                      to="/workspace/quotes/$id"
                      params={{ id: quote.id }}
                      search={search}
                      className="font-medium !text-primary hover:underline"
                    >
                      QTE-{String(quote.seqNumber).padStart(3, '0')}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground sm:hidden">
                      <bdi>{customerName(quote.clientId)}</bdi> · {formatDocDate(quote.issueDate, lang)}
                    </p>
                  </td>
                  <td className="hidden px-5 py-4 text-foreground sm:table-cell"><bdi>{customerName(quote.clientId)}</bdi></td>
                  <td className="hidden whitespace-nowrap px-5 py-4 text-muted-foreground sm:table-cell">
                    {formatDocDate(quote.issueDate, lang)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-4 text-end font-medium tabular-nums text-foreground sm:px-5">
                    {formatMoney(quote.total, lang)}
                    <div className="mt-1 sm:hidden">
                      <Badge
                        className={cn('border', quoteStatusTone[quote.status])}
                        variant="outline"
                      >
                        {renderQuoteStatus(quote.status, lang)}
                      </Badge>
                    </div>
                  </td>
                  <td className="hidden px-5 py-4 sm:table-cell">
                    <Badge
                      className={cn('border', quoteStatusTone[quote.status])}
                      variant="outline"
                    >
                      {renderQuoteStatus(quote.status, lang)}
                    </Badge>
                  </td>
                  <td className="px-2 py-3 text-end">
                    <DeleteDocumentButton
                      lang={lang}
                      name={`QTE-${String(quote.seqNumber).padStart(3, '0')}`}
                      onDelete={() => deleteMutation.mutateAsync({ id: quote.id })}
                    />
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
