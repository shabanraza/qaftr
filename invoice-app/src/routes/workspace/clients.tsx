import { useEffect, useState } from 'react'
import { createFileRoute, useNavigate, useRouterState } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { inferRouterOutputs } from '@trpc/server'
import type { TRPCRouter } from '#/integrations/trpc/router'
import { PencilIcon, Plus } from 'lucide-react'
import { useTRPC } from '#/integrations/trpc/react'
import { ClientB2bBadge } from '#/components/workspace/ClientB2bDetails'
import { CLIENT_FORM_COPY } from '#/components/workspace/ClientFormFields'
import { CustomerDialog } from '#/components/workspace/CustomerDialog'
import { ClickableRow, ListToolbar, noMatches } from '#/components/workspace/WorkspaceList'
import { WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { WorkspaceEmpty, WorkspaceError } from '#/components/workspace/WorkspaceState'
import { Button } from '#/components/ui/button'
import { Skeleton } from '#/components/ui/skeleton'
import { buildClientPayload } from '#/lib/workspace/client-form'
import type { ClientForm } from '#/lib/workspace/client-form'
import { countLabel } from '#/lib/workspace/count-label'
import { matchesSearch } from '#/lib/workspace/list-search'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'

type Client = inferRouterOutputs<TRPCRouter>['clients']['list'][number]

export const Route = createFileRoute('/workspace/clients')({
  validateSearch: marketingSearchSchema,
  loader: async ({ context }) => {
    if (typeof window === 'undefined') return

    void context.queryClient.prefetchQuery(context.trpc.clients.list.queryOptions())
  },
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    return buildMarketingHead({
      title: lang === 'ar' ? 'العملاء — قافتر' : 'Customers — Qaftr',
      description:
        lang === 'ar'
          ? 'إدارة عملاء قافتر المحفوظين.'
          : 'Manage saved Qaftr customers.',
      path: '/workspace/clients',
      lang,
    })
  },
  component: WorkspaceClientsPage,
})

const COPY = {
  ar: {
    status: 'فواتير الشركات',
    edit: 'تعديل',
    new: 'عميل جديد',
    empty: 'لا يوجد عملاء محفوظون بعد.',
  },
  en: {
    status: 'B2B invoices',
    edit: 'Edit',
    new: 'New customer',
    empty: 'No saved customers yet.',
  },
}

function WorkspaceClientsPage() {
  const search = Route.useSearch()
  const lang = resolveLang({ lang: search.lang })
  const copy = { ...CLIENT_FORM_COPY[lang], ...COPY[lang] }
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { data: clients, isLoading, isError, refetch } = useQuery(trpc.clients.list.queryOptions())
  const createClientMutation = useMutation(trpc.clients.create.mutationOptions())
  const updateClientMutation = useMutation(trpc.clients.update.mutationOptions())

  // `client` null: add a new one; `missing`: mark what blocks a B2B invoice.
  const [dialog, setDialog] = useState<{ client: Client | null; missing: boolean } | null>(null)
  const [query, setQuery] = useState('')
  const shown = (clients ?? []).filter((c) => matchesSearch(query, [c.name, c.vatNumber, c.email, c.phone]))

  // "New > Customer" on the dashboard links here with #new.
  const hash = useRouterState({ select: (state) => state.location.hash })
  const navigate = useNavigate()
  useEffect(() => {
    if (hash === 'new') setDialog({ client: null, missing: false })
  }, [hash])

  function closeDialog() {
    setDialog(null)
    // So the same link works again.
    if (hash) void navigate({ to: '/workspace/clients', search, replace: true })
  }

  async function saveCustomer(form: ClientForm, id?: string) {
    if (id) await updateClientMutation.mutateAsync({ id, data: buildClientPayload(form, 'update') })
    else await createClientMutation.mutateAsync(buildClientPayload(form, 'create'))
    await queryClient.invalidateQueries(trpc.clients.list.queryFilter())
  }

  return (
    <WorkspaceShell
      lang={lang}
      active="clients"
      title={countLabel('customers', clients?.length, lang)}
      actions={
        <Button type="button" size="sm" className="qaftr-btn-primary" onClick={() => setDialog({ client: null, missing: false })}>
          <Plus className="size-3.5" />
          {copy.new}
        </Button>
      }
    >
      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="mt-2 h-12 w-full rounded-md" />
          <Skeleton className="mt-2 h-12 w-full rounded-md" />
        </div>
      ) : isError && !clients ? (
        <WorkspaceError lang={lang} onRetry={() => void refetch()} />
      ) : !clients?.length ? (
        <WorkspaceEmpty text={copy.empty}>
          <Button type="button" variant="outline" size="sm" onClick={() => setDialog({ client: null, missing: false })}>
            {copy.create}
          </Button>
        </WorkspaceEmpty>
      ) : (
        <>
        <ListToolbar lang={lang} search={query} onSearch={setQuery} />
        {!shown.length ? (
          <WorkspaceEmpty text={noMatches(lang)} />
        ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3 text-start">{copy.name}</th>
                <th className="hidden px-5 py-3 text-start md:table-cell">{copy.vat}</th>
                <th className="hidden px-5 py-3 text-start md:table-cell">{copy.email}</th>
                <th className="hidden px-5 py-3 text-start md:table-cell">{copy.phone}</th>
                <th className="px-3 py-3 text-start sm:px-5">{copy.status}</th>
                <th className="px-5 py-3">
                  <span className="sr-only">{copy.edit}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {shown.map((client) => (
                <ClickableRow key={client.id} onOpen={() => setDialog({ client, missing: false })}>
                  <td className="px-5 py-3 font-medium text-foreground"><bdi>{client.name}</bdi></td>
                  <td className="hidden px-5 py-3 text-muted-foreground md:table-cell">
                    <span dir="ltr">{client.vatNumber || '—'}</span>
                  </td>
                  <td className="hidden px-5 py-3 text-muted-foreground md:table-cell">{client.email || '—'}</td>
                  <td className="hidden px-5 py-3 text-muted-foreground md:table-cell">
                    <span dir="ltr">{client.phone || '—'}</span>
                  </td>
                  <td className="px-5 py-3">
                    <ClientB2bBadge lang={lang} client={client} onFix={() => setDialog({ client, missing: true })} />
                  </td>
                  <td className="px-5 py-3 text-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setDialog({ client, missing: false })}
                      aria-label={`${copy.edit} ${client.name}`}
                    >
                      <PencilIcon className="size-3.5" aria-hidden />
                      <span className="max-sm:hidden">{copy.edit}</span>
                    </Button>
                  </td>
                </ClickableRow>
              ))}
            </tbody>
          </table>
        </div>
        )}
        </>
      )}
      {dialog ? (
        <CustomerDialog
          key={dialog.client?.id ?? 'new'}
          lang={lang}
          client={dialog.client}
          markMissing={dialog.missing}
          onSave={saveCustomer}
          onClose={closeDialog}
        />
      ) : null}
    </WorkspaceShell>
  )
}
