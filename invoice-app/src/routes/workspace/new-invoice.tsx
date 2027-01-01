import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTRPC } from '#/integrations/trpc/react'
import { WorkspaceInvoiceEditor } from '#/components/workspace/WorkspaceInvoiceEditor'
import type { CreateInvoiceInput } from '#/components/workspace/WorkspaceInvoiceEditor'
import { Skeleton } from '#/components/ui/skeleton'
import { buildClientPayload } from '#/lib/workspace/client-form'
import type { ClientForm } from '#/lib/workspace/client-form'
import { nextDocumentSeq } from '#/lib/workspace/invoice-editor'
import { useHideBranding } from '#/lib/billing/use-hide-branding'
import { allowanceLeft } from '#/lib/zatca/allowance'
import { clearsFirst } from '#/lib/zatca/invoice-view'
import { WorkspacePage } from '#/components/workspace/WorkspaceList'
import { WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'

export const Route = createFileRoute('/workspace/new-invoice')({
  validateSearch: marketingSearchSchema,
  loader: ({ context }) => {
    if (typeof window === 'undefined') return
    void Promise.all([
      context.queryClient.prefetchQuery(context.trpc.business.get.queryOptions()),
      context.queryClient.prefetchQuery(context.trpc.clients.list.queryOptions()),
      context.queryClient.prefetchQuery(context.trpc.invoices.list.queryOptions()),
      context.queryClient.prefetchQuery(context.trpc.zatca.status.queryOptions()),
    ])
  },
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    return buildMarketingHead({
      title: lang === 'ar' ? 'فاتورة جديدة — قافتر' : 'New invoice — Qaftr',
      description:
        lang === 'ar'
          ? 'أنشئ فاتورة جديدة داخل مكتب قافتر.'
          : 'Create a new invoice inside the Qaftr workspace.',
      path: '/workspace/new-invoice',
      lang,
    })
  },
  component: WorkspaceNewInvoicePage,
})

function WorkspaceNewInvoicePage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const trpc = useTRPC()
  const hideBranding = useHideBranding()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const businessQuery = useQuery(trpc.business.get.queryOptions())
  const clientsQuery = useQuery(trpc.clients.list.queryOptions())
  const invoicesQuery = useQuery(trpc.invoices.list.queryOptions())
  const { data: zatcaStatus, isLoading: zatcaLoading } = useQuery(trpc.zatca.status.queryOptions())
  const createMutation = useMutation(trpc.invoices.create.mutationOptions())
  const createClientMutation = useMutation(trpc.clients.create.mutationOptions())
  const updateClientMutation = useMutation(trpc.clients.update.mutationOptions())

  const loading = businessQuery.isLoading || clientsQuery.isLoading
  const nextSeq = nextDocumentSeq(invoicesQuery.data ?? [], businessQuery.data?.lastDeletedInvoiceSeq)

  // The page detail: the number this invoice will get.
  const title =
    loading || !invoicesQuery.data
      ? lang === 'ar' ? 'فاتورة جديدة' : 'New invoice'
      : `${lang === 'ar' ? 'فاتورة جديدة' : 'New invoice'} · INV-${String(nextSeq).padStart(3, '0')}`

  async function handleSaveCustomer(form: ClientForm, id?: string) {
    const saved = id
      ? await updateClientMutation.mutateAsync({ id, data: buildClientPayload(form, 'update') })
      : await createClientMutation.mutateAsync(buildClientPayload(form, 'create'))
    // Put it in the list at once, so the editor can select it without waiting for a refetch.
    queryClient.setQueryData(trpc.clients.list.queryKey(), (list) => [...(list ?? []).filter((c) => c.id !== saved.id), saved])
    void queryClient.invalidateQueries(trpc.clients.list.queryFilter())
    return saved.id
  }

  async function handleSave(input: CreateInvoiceInput) {
    const created = await createMutation.mutateAsync(input)
    // The invoice page sends it to ZATCA when the business is connected.
    void queryClient.invalidateQueries(trpc.invoices.list.queryFilter())
    await navigate({
      to: '/workspace/invoices/$id',
      params: { id: created.id },
      search: lang === 'en' ? { lang: 'en' } : {},
    })
  }

  return (
    <WorkspaceShell lang={lang} title={title} parent={{ to: '/workspace/invoices', label: lang === 'ar' ? 'الفواتير' : 'Invoices' }}>
      {loading ? (
        <WorkspacePage>
          <Skeleton className="h-96 w-full" />
        </WorkspacePage>
      ) : (
        <WorkspaceInvoiceEditor
          lang={lang}
          business={businessQuery.data ?? null}
          clients={clientsQuery.data ?? []}
          nextSeq={nextSeq}
          zatcaConnected={Boolean(zatcaStatus?.unit?.autoSend && !zatcaStatus.gate && !zatcaStatus.problem && allowanceLeft(zatcaStatus.allowance))}
          clearanceFirst={clearsFirst(zatcaStatus)}
          clearanceLoading={zatcaLoading}
          hideBranding={hideBranding}
          onSave={handleSave}
          onSaveCustomer={handleSaveCustomer}
        />
      )}
    </WorkspaceShell>
  )
}
