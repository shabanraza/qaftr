import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTRPC } from '#/integrations/trpc/react'
import { WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { formatMoney } from '#/lib/instant-invoice/copy'
import { formatDocDate } from '#/lib/workspace/document-display'
import { DeleteDocumentButton } from '#/components/workspace/DeleteDocumentButton'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '#/components/ui/empty'
import { Skeleton } from '#/components/ui/skeleton'
import { cn } from '#/lib/utils'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'

export const quoteStatusTone = {
  draft: "bg-muted/80 text-muted-foreground border-muted-foreground/20",
  pending: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
  accepted: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
  rejected: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
  converted: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
}

export function renderQuoteStatus(status: string, lang: 'ar' | 'en') {
  if (lang === 'ar') {
    switch (status) {
      case 'draft': return 'مسودة'
      case 'pending': return 'معلق'
      case 'accepted': return 'مقبول'
      case 'rejected': return 'مرفوض'
      case 'converted': return 'متحول لفاتورة'
      default: return status
    }
  } else {
    switch (status) {
      case 'draft': return 'Draft'
      case 'pending': return 'Pending'
      case 'accepted': return 'Accepted'
      case 'rejected': return 'Rejected'
      case 'converted': return 'Converted'
      default: return status
    }
  }
}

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

  const { data: quotes, isLoading } = useQuery(trpc.quotes.list.queryOptions())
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
          title: 'عروض الأسعار',
          subtitle: 'كل عروض أسعارك وحالتها.',
          new: 'عرض سعر جديد',
          quote: 'عرض السعر',
          date: 'التاريخ',
          amount: 'المبلغ',
          status: 'الحالة',
          actions: 'إجراءات',
          empty: 'لا توجد عروض أسعار محفوظة بعد.',
          emptyHint: 'أنشئ أول عرض سعر واحفظه وقم بتحويله لاحقاً إلى فاتورة بضغطة زر.',
          emptyCta: 'أنشئ عرض سعر',
          customer: 'العميل',
          walkIn: 'بيع مباشر',
        }
      : {
          title: 'Quotes',
          subtitle: 'All your quotes and where they stand.',
          new: 'New quote',
          quote: 'Quote',
          date: 'Date',
          amount: 'Amount',
          status: 'Status',
          actions: 'Actions',
          empty: 'No saved quotes yet.',
          emptyHint: 'Create your first quote, send it to a customer, and convert it to an invoice later with one click.',
          emptyCta: 'Create quote',
          customer: 'Customer',
          walkIn: 'Walk-in sale',
        }

  return (
    <WorkspaceShell
      lang={lang}
      active="quotes"
      title={copy.title}
      subtitle={copy.subtitle}
      actions={
        <Button asChild size="sm" className="qaftr-btn-primary">
          <Link to="/workspace/quotes/new" search={search}>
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
      ) : !quotes?.length ? (
        <Empty className="m-5 border-border bg-background/50">
          <EmptyHeader>
            <EmptyTitle>{copy.empty}</EmptyTitle>
            <EmptyDescription>{copy.emptyHint}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild variant="outline">
              <Link to="/workspace/quotes/new" search={search}>
                {copy.emptyCta}
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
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
              {quotes.map((quote) => (
                <tr key={quote.id} className="hover:bg-background/50">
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
                      {customerName(quote.clientId)} · {formatDocDate(quote.issueDate, lang)}
                    </p>
                  </td>
                  <td className="hidden px-5 py-4 text-foreground sm:table-cell">{customerName(quote.clientId)}</td>
                  <td className="hidden whitespace-nowrap px-5 py-4 text-muted-foreground sm:table-cell">
                    {formatDocDate(quote.issueDate, lang)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-4 text-end font-medium tabular-nums text-foreground sm:px-5">
                    {formatMoney(quote.total, lang)}
                    <div className="mt-1 sm:hidden">
                      <Badge
                        className={cn('border', quoteStatusTone[quote.status as keyof typeof quoteStatusTone])}
                        variant="outline"
                      >
                        {renderQuoteStatus(quote.status, lang)}
                      </Badge>
                    </div>
                  </td>
                  <td className="hidden px-5 py-4 sm:table-cell">
                    <Badge
                      className={cn('border', quoteStatusTone[quote.status as keyof typeof quoteStatusTone])}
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WorkspaceShell>
  )
}
