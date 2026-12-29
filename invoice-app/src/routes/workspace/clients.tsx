import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { PencilIcon } from 'lucide-react'
import { useTRPC } from '#/integrations/trpc/react'
import { WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'
import { Button } from '#/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '#/components/ui/empty'
import { Skeleton } from '#/components/ui/skeleton'
import { buyerStandardReadiness } from '@zatca/shared'
import type { PartyIssue } from '@zatca/shared'
import { ClientB2bBadge } from '#/components/workspace/ClientB2bDetails'
import { ClientFormFields, CLIENT_FORM_COPY } from '#/components/workspace/ClientFormFields'
import { parseProfileError } from '#/lib/zatca/party-input'
import { buildClientPayload, checkClientForm, clientToForm, emptyClientForm } from '#/lib/workspace/client-form'
import type { ClientForm } from '#/lib/workspace/client-form'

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
    title: 'العملاء',
    subtitle: 'احفظ بيانات عملائك لاستخدامها في الفواتير وعروض الأسعار.',
    status: 'فواتير الشركات',
    edit: 'تعديل',
    saved: 'تم حفظ العميل.',
    empty: 'لا يوجد عملاء محفوظون بعد.',
    emptyHint: 'أضف أول عميل لإعادة استخدام بياناته عند إنشاء الفواتير.',
  },
  en: {
    title: 'Customers',
    subtitle: 'Save your customers once and reuse them on invoices and quotes.',
    status: 'B2B invoices',
    edit: 'Edit',
    saved: 'Customer saved.',
    empty: 'No saved customers yet.',
    emptyHint: 'Add your first customer to reuse their details when creating invoices.',
  },
}

function WorkspaceClientsPage() {
  const search = Route.useSearch()
  const lang = resolveLang({ lang: search.lang })
  const copy = { ...CLIENT_FORM_COPY[lang], ...COPY[lang] }
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const { data: clients, isLoading } = useQuery(trpc.clients.list.queryOptions())
  const createClientMutation = useMutation(trpc.clients.create.mutationOptions())
  const updateClientMutation = useMutation(trpc.clients.update.mutationOptions())

  const [form, setForm] = useState<ClientForm>(emptyClientForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [issues, setIssues] = useState<PartyIssue[]>([])
  const formRef = useRef<HTMLFormElement>(null)

  const saving = createClientMutation.isPending || updateClientMutation.isPending
  const editing = editingId ? clients?.find((c) => c.id === editingId) : undefined

  /** Open a client in the form; showMissing marks what blocks a B2B invoice. */
  function startEdit(id: string, showMissing = false) {
    const client = clients?.find((c) => c.id === id)
    if (!client) return
    setEditingId(id)
    setForm(clientToForm(client))
    setIssues(showMissing ? buyerStandardReadiness(client).issues : [])
    setFormError(null)
    setNotice(null)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    formRef.current?.querySelector<HTMLInputElement>('#client-name')?.focus({ preventScroll: true })
  }

  function resetForm() {
    setEditingId(null)
    setForm(emptyClientForm())
    setIssues([])
    setFormError(null)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice(null)
    const checked = checkClientForm(form)
    setIssues(checked.issues)
    setFormError(checked.error ? copy.errors[checked.error] : null)
    if (checked.error) return

    try {
      if (editingId) {
        await updateClientMutation.mutateAsync({ id: editingId, data: buildClientPayload(form, 'update') })
      } else {
        await createClientMutation.mutateAsync(buildClientPayload(form, 'create'))
      }
      await queryClient.invalidateQueries(trpc.clients.list.queryFilter())
      resetForm()
      setNotice(copy.saved)
    } catch (error) {
      const serverIssues = parseProfileError(error instanceof Error ? error.message : undefined)
      setIssues(serverIssues)
      setFormError(copy.errors[serverIssues.length ? 'checkFields' : 'saveFailed'])
    }
  }

  return (
    <WorkspaceShell
      lang={lang}
      active="clients"
      title={copy.title}
      subtitle={copy.subtitle}
      actions={
        editingId ? null : (
          <Button type="submit" form="client-form" size="sm" className="qaftr-btn-primary" disabled={saving}>
            {saving ? copy.saving : copy.create}
          </Button>
        )
      }
    >
      <form
        id="client-form"
        ref={formRef}
        onSubmit={handleSubmit}
        className="scroll-mt-20 border-b border-border px-5 py-6"
      >
        <div className="flex max-w-4xl flex-col gap-5">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {editing ? `${copy.editTitle}: ${editing.name}` : copy.createTitle}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{editing ? copy.editHint : copy.createHint}</p>
          </div>
          <ClientFormFields
            lang={lang}
            form={form}
            setForm={setForm}
            issues={issues}
            setIssues={setIssues}
            detailsKey={editingId ?? 'new'}
            detailsOpen={Boolean(editingId)}
          />
          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          {notice ? <p className="text-sm text-primary" role="status">{notice}</p> : null}
          {editingId ? (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" className="qaftr-btn-primary" disabled={saving}>
                {saving ? copy.saving : copy.saveChanges}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={resetForm} disabled={saving}>
                {copy.cancel}
              </Button>
            </div>
          ) : null}
        </div>
      </form>

      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="mt-2 h-12 w-full rounded-md" />
          <Skeleton className="mt-2 h-12 w-full rounded-md" />
        </div>
      ) : !clients?.length ? (
        <Empty className="m-5 border-border bg-background/50">
          <EmptyHeader>
            <EmptyTitle>{copy.empty}</EmptyTitle>
            <EmptyDescription>{copy.emptyHint}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3 text-start">{copy.name}</th>
                <th className="hidden px-5 py-3 text-start md:table-cell">{copy.vat}</th>
                <th className="hidden px-5 py-3 text-start md:table-cell">{copy.email}</th>
                <th className="hidden px-5 py-3 text-start md:table-cell">{copy.phone}</th>
                <th className="px-5 py-3 text-start">{copy.status}</th>
                <th className="px-5 py-3">
                  <span className="sr-only">{copy.edit}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {clients.map((client) => (
                <tr
                  key={client.id}
                  className={client.id === editingId ? 'bg-primary/5' : 'hover:bg-background/50'}
                >
                  <td className="px-5 py-3 font-medium text-foreground">{client.name}</td>
                  <td className="hidden px-5 py-3 text-muted-foreground md:table-cell">
                    <span dir="ltr">{client.vatNumber || '—'}</span>
                  </td>
                  <td className="hidden px-5 py-3 text-muted-foreground md:table-cell">{client.email || '—'}</td>
                  <td className="hidden px-5 py-3 text-muted-foreground md:table-cell">
                    <span dir="ltr">{client.phone || '—'}</span>
                  </td>
                  <td className="px-5 py-3">
                    <ClientB2bBadge lang={lang} client={client} onFix={() => startEdit(client.id, true)} />
                  </td>
                  <td className="px-5 py-3 text-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => startEdit(client.id)}
                      aria-label={`${copy.edit} ${client.name}`}
                    >
                      <PencilIcon className="size-3.5" aria-hidden />
                      {copy.edit}
                    </Button>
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
