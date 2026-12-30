import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { documentNumber } from '#/lib/zatca/document-kind'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authClient } from '#/lib/auth-client'
import { buildSignedOutRedirect } from '#/lib/auth-guard'
import { ClientAuthGuard } from '#/components/auth/ClientAuthGuard'
import { useTRPC } from '#/integrations/trpc/react'
import { MarketingLayout } from '#/components/marketing/MarketingLayout'
import { langDir, marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'
import { formatMoney } from '#/lib/instant-invoice/copy'
import { cn } from '#/lib/utils'
import { formatDocDate } from '#/lib/workspace/document-display'
import { documentBadge } from '#/lib/workspace/money-totals'
import { DeleteDocumentButton } from '#/components/workspace/DeleteDocumentButton'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Card, CardContent } from '#/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyTitle,
} from '#/components/ui/empty'
import { Skeleton } from '#/components/ui/skeleton'

export const Route = createFileRoute('/invoices/')({
  validateSearch: marketingSearchSchema,
  beforeLoad: async ({ search, location }) => {
    if (typeof window === 'undefined') return

    const session = await authClient.getSession()
    if (!session.data?.user) {
      throw redirect(buildSignedOutRedirect(search, location.pathname))
    }
  },
  loader: async ({ context }) => {
    if (typeof window === 'undefined') return

    await context.queryClient.ensureQueryData(context.trpc.invoices.list.queryOptions())
  },
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    return buildMarketingHead({
      title: lang === 'ar' ? 'فواتيري — قافتر' : 'My invoices — Qaftr',
      description: lang === 'ar' ? 'فواتيرك المحفوظة في حساب قافتر.' : 'Invoices saved to your Qaftr account.',
      path: '/invoices',
      lang,
    })
  },
  component: () => (
    <ClientAuthGuard>
      <InvoicesPage />
    </ClientAuthGuard>
  ),
})

function InvoicesPage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const dir = langDir(lang)
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const search = lang === 'en' ? { lang: 'en' as const } : {}

  const { data: invoices, isLoading } = useQuery(trpc.invoices.list.queryOptions())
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
          title: 'فواتيري',
          subtitle: 'فواتيرك المحفوظة في حساب قافتر',
          new: '+ فاتورة جديدة',
          loading: 'جاري التحميل…',
          empty: 'لا توجد فواتير محفوظة بعد.',
          emptyCta: 'أنشئ فاتورتك الأولى',
        }
      : {
          title: 'My invoices',
          subtitle: 'Invoices saved to your Qaftr account',
          new: '+ New invoice',
          loading: 'Loading…',
          empty: 'No saved invoices yet.',
          emptyCta: 'Create your first invoice',
        }

  return (
    <MarketingLayout lang={lang}>
      <div dir={dir} lang={lang} className="mx-auto max-w-4xl px-5 py-12 md:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-[family-name:var(--font-qaftr-display)] text-3xl font-bold text-foreground">
              {copy.title}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">{copy.subtitle}</p>
          </div>
          <Button asChild>
            <Link to="/" search={search} hash="invoice-tool" className="no-underline">
              {copy.new}
            </Link>
          </Button>
        </div>

        {isLoading ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ) : !invoices?.length ? (
          <Empty className="border-border bg-card">
            <EmptyHeader>
              <EmptyTitle>{copy.empty}</EmptyTitle>
            </EmptyHeader>
            <EmptyContent>
              <Button asChild variant="outline">
                <Link to="/" search={search} hash="invoice-tool" className="no-underline">
                  {copy.emptyCta}
                </Link>
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <ul className="flex flex-col gap-3">
            {invoices.map((invoice) => (
              <li key={invoice.id}>
                <Card className="py-4 shadow-none">
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 px-4">
                    <div>
                      <Link
                        to="/invoices/$id"
                        params={{ id: invoice.id }}
                        search={lang === 'en' ? { lang: 'en' } : {}}
                        className="font-bold text-primary no-underline hover:underline"
                      >
                        {documentNumber(invoice.seqNumber, invoice.zatcaKind)}
                      </Link>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {formatDocDate(invoice.issueDate, lang)} · {formatMoney(invoice.total, lang)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={cn('border', documentBadge(invoice, lang).tone)} variant="outline">
                        {documentBadge(invoice, lang).label}
                      </Badge>
                      {invoice.zatcaStatus === 'not_required' || invoice.zatcaStatus === 'draft' ? (
                        <DeleteDocumentButton
                          lang={lang}
                          name={documentNumber(invoice.seqNumber, invoice.zatcaKind)}
                          onDelete={() => deleteMutation.mutateAsync({ id: invoice.id })}
                        />
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </MarketingLayout>
  )
}
