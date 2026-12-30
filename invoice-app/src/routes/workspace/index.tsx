import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { ExpiredLinkNotice } from '#/components/workspace/ExpiredLinkNotice'
import { useTRPC } from '#/integrations/trpc/react'
import { MoneyDeskDashboard } from '#/components/workspace/MoneyDeskDashboard'
import { NewMenu, WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { Skeleton } from '#/components/ui/skeleton'
import { Button } from '#/components/ui/button'
import { WorkspaceEmpty, WorkspaceError } from '#/components/workspace/WorkspaceState'

const searchSchema = marketingSearchSchema.extend({
  // Added by the sign-in service when an email confirmation link fails.
  error: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/workspace/')({
  validateSearch: searchSchema,
  loader: async ({ context }) => {
    if (typeof window === 'undefined') return

    void Promise.all([
      context.queryClient.prefetchQuery(context.trpc.invoices.list.queryOptions()),
      context.queryClient.prefetchQuery(context.trpc.clients.list.queryOptions()),
    ])
  },
  component: WorkspacePageIndex,
})

function WorkspacePageIndex() {
  const { lang: searchLang, error } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const trpc = useTRPC()
  const search = lang === 'en' ? { lang: 'en' as const } : {}

  const invoicesQuery = useQuery(trpc.invoices.list.queryOptions())
  const clientsQuery = useQuery(trpc.clients.list.queryOptions())

  const isLoading = invoicesQuery.isLoading || clientsQuery.isLoading
  const invoices = invoicesQuery.data ?? []
  const clients = clientsQuery.data ?? []
  const failed = [invoicesQuery, clientsQuery].filter((query) => query.isError && query.data === undefined)
  const title = lang === 'ar' ? 'لوحة التحكم' : 'Dashboard'
  const clientsById = new Map(clients.map((client) => [client.id, client]))

  const copy =
    lang === 'ar'
      ? {
          emptyTitle: 'ابدأ بأول فاتورة محفوظة',
          emptyCta: 'أنشئ فاتورة الآن',
        }
      : {
          emptyTitle: 'Start with your first saved invoice',
          emptyCta: 'Create an invoice',
        }

  return (
    <>
      {error ? <ExpiredLinkNotice lang={lang} /> : null}
      {failed.length ? (
        <WorkspaceShell lang={lang} active="overview" title={title} actions={<NewMenu lang={lang} />}>
          <WorkspaceError lang={lang} onRetry={() => failed.forEach((query) => void query.refetch())} />
        </WorkspaceShell>
      ) : isLoading ? (
        <WorkspaceShell lang={lang} active="overview" title={title} actions={<NewMenu lang={lang} />}>
          <div aria-busy="true">
            <div className="grid grid-cols-2 gap-4 border-b border-border p-5 xl:grid-cols-4">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
            <div className="space-y-2 p-5">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          </div>
        </WorkspaceShell>
      ) : invoices.length ? (
        <MoneyDeskDashboard
          lang={lang}
          invoices={invoices.map((invoice) => ({
            id: invoice.id,
            seqNumber: invoice.seqNumber,
            status: invoice.status,
            issueDate: new Date(invoice.issueDate),
            dueDate: invoice.dueDate ? new Date(invoice.dueDate) : null,
            total: invoice.total,
            clientName: invoice.clientId ? clientsById.get(invoice.clientId)?.name ?? null : null,
            clientPhone: invoice.clientId ? clientsById.get(invoice.clientId)?.phone ?? null : null,
            zatcaKind: invoice.zatcaKind,
            zatcaStatus: invoice.zatcaStatus,
            zatcaTest: invoice.zatcaTest,
            zatcaHold: invoice.zatcaHold,
          }))}
          clientCount={clients.length}
        />
      ) : (
        <WorkspaceShell lang={lang} active="overview" title={title} actions={<NewMenu lang={lang} />}>
          <WorkspaceEmpty text={copy.emptyTitle}>
            <Button asChild>
              <Link to="/workspace/new-invoice" search={search}>
                {copy.emptyCta}
              </Link>
            </Button>
          </WorkspaceEmpty>
        </WorkspaceShell>
      )}
    </>
  )
}
