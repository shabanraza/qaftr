import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTRPC } from '#/integrations/trpc/react'
import { WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { WorkspaceQuoteForm } from '#/components/workspace/WorkspaceQuoteForm'
import type { NewQuote } from '#/components/workspace/WorkspaceQuoteForm'
import { buildClientPayload } from '#/lib/workspace/client-form'
import type { ClientForm } from '#/lib/workspace/client-form'
import { countLabel } from '#/lib/workspace/count-label'
import { formatDocDate } from '#/lib/workspace/document-display'
import { nextDocumentSeq } from '#/lib/workspace/invoice-editor'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'

export const Route = createFileRoute('/workspace/quotes/new')({
  validateSearch: marketingSearchSchema,
  loader: async ({ context }) => {
    if (typeof window === 'undefined') return

    void Promise.all([
      context.queryClient.prefetchQuery(context.trpc.business.get.queryOptions()),
      context.queryClient.prefetchQuery(context.trpc.clients.list.queryOptions()),
    ])
  },
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    return buildMarketingHead({
      title: lang === 'ar' ? 'عرض سعر جديد — قافتر' : 'New Quote — Qaftr',
      description:
        lang === 'ar'
          ? 'أنشئ عرض سعر جديد داخل مكتب قافتر.'
          : 'Create a new quote inside the Qaftr workspace.',
      path: '/workspace/quotes/new',
      lang,
    })
  },
  component: WorkspaceNewQuotePage,
})

function WorkspaceNewQuotePage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const navigate = useNavigate()
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const search = lang === 'en' ? { lang: 'en' as const } : {}

  const { data: business } = useQuery(trpc.business.get.queryOptions())
  const { data: clients = [] } = useQuery(trpc.clients.list.queryOptions())
  const { data: quotes } = useQuery(trpc.quotes.list.queryOptions())
  const createQuoteMutation = useMutation(trpc.quotes.create.mutationOptions())
  const createClientMutation = useMutation(trpc.clients.create.mutationOptions())
  const updateClientMutation = useMutation(trpc.clients.update.mutationOptions())

  async function handleSaveCustomer(form: ClientForm, id?: string) {
    const saved = id
      ? await updateClientMutation.mutateAsync({ id, data: buildClientPayload(form, 'update') })
      : await createClientMutation.mutateAsync(buildClientPayload(form, 'create'))
    // Put it in the list at once, so the form can select it without waiting for a refetch.
    queryClient.setQueryData(trpc.clients.list.queryKey(), (list) => [...(list ?? []).filter((c) => c.id !== saved.id), saved])
    void queryClient.invalidateQueries(trpc.clients.list.queryFilter())
    return saved.id
  }

  async function handleCreateQuote(input: NewQuote) {
    const quote = await createQuoteMutation.mutateAsync(input)
    void queryClient.invalidateQueries(trpc.quotes.list.queryFilter())
    // A typed-in customer was saved too; without this the list shows the quote as a walk-in sale.
    void queryClient.invalidateQueries(trpc.clients.list.queryFilter())
    void navigate({ to: '/workspace/quotes/$id', params: { id: quote.id }, search })
  }

  // The page detail: the number and date this quote will get.
  const title = quotes
    ? `QTE-${String(nextDocumentSeq(quotes)).padStart(3, '0')} · ${formatDocDate(new Date(), lang)}`
    : countLabel('quotes', undefined, lang)

  return (
    <WorkspaceShell lang={lang} active="quotes" title={title}>
      <WorkspaceQuoteForm
        lang={lang}
        business={business ?? null}
        clients={clients}
        onCreateClient={(client) => createClientMutation.mutateAsync(client)}
        onCreateQuote={handleCreateQuote}
        onSaveCustomer={handleSaveCustomer}
      />
    </WorkspaceShell>
  )
}
