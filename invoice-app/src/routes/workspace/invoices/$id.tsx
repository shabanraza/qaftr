import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { documentNumber, isNote } from '#/lib/zatca/document-kind'
import { useState } from 'react'
import { Spinner } from '#/components/ui/spinner'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTRPC } from '#/integrations/trpc/react'
import { track } from '#/lib/analytics/track'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'
import { WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { ZatcaInvoicePanel } from '#/components/workspace/ZatcaInvoicePanel'
import type { NoteInput } from '#/components/workspace/ZatcaNoteForm'
import { formatMoney, getInstantInvoiceCopy } from '#/lib/instant-invoice/copy'
import { downloadInvoicePdf } from '#/lib/instant-invoice/invoice-pdf'
import { formatDocDate, savedInvoiceType, whatsappMessage, whatsappUrl } from '#/lib/workspace/document-display'
import { savedInvoiceToPdf } from '#/lib/workspace/saved-invoice-pdf'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Separator } from '#/components/ui/separator'
import { Skeleton } from '#/components/ui/skeleton'
import { cn } from '#/lib/utils'
import { invoiceStatusTone, renderInvoiceStatus } from '#/lib/workspace/invoice-status'

export const Route = createFileRoute('/workspace/invoices/$id')({
  validateSearch: marketingSearchSchema,
  loader: async ({ context, params }) => {
    if (typeof window === 'undefined') return

    void Promise.all([
      context.queryClient.prefetchQuery(context.trpc.invoices.get.queryOptions({ id: params.id })),
      context.queryClient.prefetchQuery(context.trpc.invoices.getEvents.queryOptions({ invoiceId: params.id })),
    ])
  },
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    return buildMarketingHead({
      title: lang === 'ar' ? 'تفاصيل الفاتورة — قافتر' : 'Invoice detail — Qaftr',
      description:
        lang === 'ar'
          ? 'عرض وتحميل فاتورة محفوظة داخل مكتب قافتر.'
          : 'View and download a saved invoice inside the Qaftr workspace.',
      path: '/workspace/invoices',
      lang,
    })
  },
  component: WorkspaceInvoiceDetailPage,
})

function WorkspaceInvoiceDetailPage() {
  const { id } = Route.useParams()
  const navigate = useNavigate()
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const toolCopy = getInstantInvoiceCopy(lang)
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const search = lang === 'en' ? { lang: 'en' as const } : {}

  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const isArabic = lang === 'ar'
  const { data: invoice, isLoading } = useQuery(trpc.invoices.get.queryOptions({ id }))
  const { data: events } = useQuery(trpc.invoices.getEvents.queryOptions({ invoiceId: id }))

  const statusMutation = useMutation({
    ...trpc.invoices.updateStatus.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries(trpc.invoices.get.queryFilter({ id }))
      void queryClient.invalidateQueries(trpc.invoices.list.queryFilter())
      void queryClient.invalidateQueries(trpc.invoices.getEvents.queryFilter({ invoiceId: id }))
    },
  })

  const { data: zatcaStatus } = useQuery(trpc.zatca.status.queryOptions())
  const refreshInvoice = () => {
    void queryClient.invalidateQueries(trpc.invoices.get.queryFilter({ id }))
    void queryClient.invalidateQueries(trpc.invoices.list.queryFilter())
  }
  const issueMutation = useMutation({ ...trpc.zatca.issueInvoice.mutationOptions(), onSettled: refreshInvoice })
  const retryMutation = useMutation({ ...trpc.zatca.retrySubmission.mutationOptions(), onSettled: refreshInvoice })
  const noteMutation = useMutation({
    ...trpc.zatca.createNote.mutationOptions(),
    onSettled: refreshInvoice,
    onSuccess: (r) => void navigate({ to: '/workspace/invoices/$id', params: { id: r.noteId }, search }),
  })

  const logEventMutation = useMutation({
    ...trpc.invoices.logEvent.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries(trpc.invoices.getEvents.queryFilter({ invoiceId: id }))
    },
  })

  const copy =
    lang === 'ar'
      ? {
          title: invoice ? documentNumber(invoice.seqNumber, invoice.zatcaKind) : 'تفاصيل الفاتورة',
          back: 'الفواتير',
          loading: 'جاري التحميل…',
          markPaid: 'تعليم كمدفوعة',
          markUnpaid: 'إلغاء الدفع',
          taxInvoice: 'فاتورة ضريبية',
          simplifiedTaxInvoice: 'فاتورة ضريبية مبسطة',
          items: 'البنود',
          subtotal: 'الإجمالي قبل الضريبة',
          vat: 'ضريبة 15٪',
          total: 'الإجمالي',
          whatsapp: 'مشاركة عبر واتساب',
          walkIn: 'بيع مباشر',
          issued: 'صدرت',
          due: 'تستحق',
          statusFailed: 'تعذر تحديث الحالة. حاول مرة أخرى.',
          noHistory: 'لا يوجد نشاط بعد.',
          timeline: 'سجل الفاتورة',
          created: 'تم إنشاء الفاتورة',
          reminder_sent: 'تمت المشاركة عبر واتساب',
          status_changed: 'تغيرت الحالة إلى',
        }
      : {
          title: invoice ? documentNumber(invoice.seqNumber, invoice.zatcaKind) : 'Invoice detail',
          back: 'Invoices',
          loading: 'Loading…',
          markPaid: 'Mark as paid',
          markUnpaid: 'Mark as unpaid',
          taxInvoice: 'Tax invoice',
          simplifiedTaxInvoice: 'Simplified tax invoice',
          items: 'Line items',
          subtotal: 'Subtotal',
          vat: 'VAT 15%',
          total: 'Total',
          whatsapp: 'Share via WhatsApp',
          walkIn: 'Walk-in sale',
          issued: 'Issued',
          due: 'Due',
          statusFailed: "Couldn't update the status. Try again.",
          noHistory: 'No activity yet.',
          timeline: 'History',
          created: 'Invoice created',
          reminder_sent: 'Shared on WhatsApp',
          status_changed: 'Status changed to',
        }

  function handleWhatsAppShare() {
    if (!invoice) return
    const invoiceNum = documentNumber(invoice.seqNumber, invoice.zatcaKind)
    const formattedAmount = formatMoney(invoice.total, lang)
    const messageText = whatsappMessage({
      lang,
      name: invoice.client?.name ?? null,
      number: invoiceNum,
      amount: formattedAmount,
      status: invoice.status,
      zatcaKind: invoice.zatcaKind,
    })


    // Open first: phones block a window that opens after waiting for the server.
    window.open(whatsappUrl(invoice.client?.phone, messageText), '_blank', 'noopener,noreferrer')
    logEventMutation.mutate({ invoiceId: id, type: 'reminder_sent', channel: 'whatsapp', notes: 'Shared on WhatsApp.' })
    track('whatsapp_share', { tool: 'workspace' })
  }

  async function handleDownload() {
    if (!invoice) return
    setDownloadError(null)
    setDownloading(true)
    try {
      await downloadInvoicePdf(savedInvoiceToPdf(invoice), lang)
    } catch (err) {
      const code = err instanceof Error ? err.message : 'PDF_EXPORT_FAILED'
      setDownloadError(
        toolCopy.errors[code as keyof typeof toolCopy.errors] ?? toolCopy.errors.PDF_EXPORT_FAILED,
      )
    } finally {
      setDownloading(false)
    }
  }

  return (
    <WorkspaceShell
      lang={lang}
      active="invoices"
      title={copy.title}
          actions={
            <>
              <Button asChild size="sm" variant="outline">
                <Link to="/workspace/invoices" search={search}>
                  {copy.back}
                </Link>
              </Button>
              {invoice ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => handleWhatsAppShare()}
                  >
                    {copy.whatsapp}
                  </Button>
                  <Button type="button" size="sm" disabled={downloading} onClick={() => void handleDownload()}>
                    {downloading ? copy.loading : toolCopy.downloadPdf}
                  </Button>
                </>
              ) : null}
            </>
          }
        >
          {isLoading || !invoice ? (
            <div className="p-5">
              <Skeleton className="h-12 w-full max-w-xl rounded-md" />
              <Skeleton className="mt-4 h-64 w-full rounded-md" />
            </div>
          ) : (
            <div className="p-5">
              {downloadError ? (
                <Alert variant="destructive" className="mb-4">
                  <AlertDescription>{downloadError}</AlertDescription>
                </Alert>
              ) : null}

              <div className="max-w-4xl border border-border bg-background/35">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border p-5">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      {invoice.zatcaKind === 'credit-note'
                        ? isArabic ? 'إشعار دائن' : 'Credit note'
                        : invoice.zatcaKind === 'debit-note'
                          ? isArabic ? 'إشعار مدين' : 'Debit note'
                          : savedInvoiceType(invoice) === 'simplified'
                            ? copy.simplifiedTaxInvoice
                            : copy.taxInvoice}
                    </p>
                    {invoice.original ? (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {isArabic ? 'للفاتورة ' : 'For invoice '}
                        <Link to="/workspace/invoices/$id" params={{ id: invoice.original.id }} search={search} className="font-medium text-foreground underline underline-offset-2">
                          {documentNumber(invoice.original.seqNumber, invoice.original.zatcaKind)}
                        </Link>
                        {invoice.adjustmentReason ? ` · ${invoice.adjustmentReason}` : ''}
                      </p>
                    ) : null}
                    <p className="mt-1 text-sm text-muted-foreground">
                      {(isArabic ? invoice.business?.nameAr : invoice.business?.nameEn || invoice.business?.nameAr) ?? '—'}
                      {' · '}
                      {invoice.client?.name ?? copy.walkIn}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {copy.issued} {formatDocDate(invoice.issueDate, lang)}
                      {invoice.dueDate ? ` · ${copy.due} ${formatDocDate(invoice.dueDate, lang)}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <p className="text-lg font-semibold tabular-nums text-foreground">
                      {formatMoney(invoice.total, lang)}
                    </p>
                    {isNote(invoice.zatcaKind) ? null : (
                      <Badge
                        className={cn('border', invoiceStatusTone[invoice.status] ?? invoiceStatusTone.draft)}
                        variant="outline"
                      >
                        {renderInvoiceStatus(invoice.status, lang)}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="p-5">
                  <p className="mb-3 text-sm font-semibold text-foreground">{copy.items}</p>
                  <ul className="divide-y divide-border border-y border-border">
                    {invoice.lineItems.map((item) => (
                      <li key={item.id} className="flex justify-between gap-3 py-3 text-sm">
                        <span className="min-w-0">
                          <span className="block text-foreground">{item.description}</span>
                          <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
                            {Number(item.qty)} × {formatMoney(item.unitPrice, lang, '')}
                          </span>
                        </span>
                        <span className="shrink-0 font-medium tabular-nums text-foreground">
                          {formatMoney(item.lineTotal, lang, '')}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="ms-auto mt-5 w-full max-w-sm space-y-3 text-sm">
                    <TotalRow label={copy.subtotal} value={formatMoney(invoice.subtotal, lang)} />
                    <TotalRow label={copy.vat} value={formatMoney(invoice.vatAmount, lang)} />
                    <Separator />
                    <TotalRow label={copy.total} value={formatMoney(invoice.total, lang)} strong />
                  </div>

                  {isNote(invoice.zatcaKind) ? null : invoice.status !== 'paid' ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-5"
                      disabled={statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ id: invoice.id, status: 'paid' })}
                    >
                      {statusMutation.isPending ? <Spinner className="size-4" /> : null}
                      {copy.markPaid}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="mt-5 text-muted-foreground"
                      disabled={statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ id: invoice.id, status: 'unpaid' })}
                    >
                      {statusMutation.isPending ? <Spinner className="size-4" /> : null}
                      {copy.markUnpaid}
                    </Button>
                  )}
                  {statusMutation.isError ? (
                    <p role="alert" className="mt-2 text-sm text-destructive">
                      {copy.statusFailed}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="mt-8 max-w-4xl">
                <ZatcaInvoicePanel
                  lang={lang}
                  invoice={invoice}
                  connected={Boolean(zatcaStatus?.unit && !zatcaStatus.gate)}
                  onIssue={() => issueMutation.mutateAsync({ invoiceId: invoice.id })}
                  onRetry={() => retryMutation.mutateAsync({ invoiceId: invoice.id })}
                  {...(isNote(invoice.zatcaKind)
                    ? {}
                    : {
                        onNote: (input: NoteInput) => noteMutation.mutateAsync({ invoiceId: invoice.id, ...input }),
                        originalLines: invoice.lineItems.map((l) => ({ description: l.description, qty: l.qty, unitPrice: l.unitPrice })),
                      })}
                />
              </div>

              {/* Event Timeline / History Section */}
              <div className="mt-8 max-w-4xl border border-border bg-card/65 p-5">
                <h3 className="text-sm font-semibold text-foreground mb-5">{copy.timeline}</h3>
                {!events || events.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{copy.noHistory}</p>
                ) : (
                  <div className="relative border-s border-border/80 ms-2 ps-4 space-y-5">
                    {events.map((evt) => {
                      const eventDate = `${formatDocDate(evt.createdAt, lang)} · ${new Date(evt.createdAt).toLocaleTimeString(
                        isArabic ? 'ar-SA' : 'en-SA',
                        { timeStyle: 'short', timeZone: 'Asia/Riyadh' },
                      )}`
                      let iconColor = 'bg-primary'
                      let eventLabel = evt.notes
                      // Stored as "Status changed from unpaid to paid."
                      const newStatus = /to (\w+)\.$/.exec(evt.notes ?? '')?.[1]
                      if (evt.type === 'created') {
                        iconColor = 'bg-green-500'
                        eventLabel = copy.created
                      } else if (evt.type === 'reminder_sent') {
                        iconColor = 'bg-primary'
                        eventLabel = copy.reminder_sent
                      } else if (evt.type === 'status_changed') {
                        iconColor = 'bg-yellow-500'
                        eventLabel = newStatus ? `${copy.status_changed} ${renderInvoiceStatus(newStatus, lang)}` : copy.status_changed
                      }

                      return (
                        <div key={evt.id} className="relative">
                          {/* Dot indicator */}
                          <div className={cn("absolute -start-[21px] top-1.5 size-2.5 rounded-full ring-4 ring-background", iconColor)} />
                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 text-xs">
                            <span className="font-semibold text-foreground">{eventLabel}</span>
                            <span className="text-muted-foreground/85 tabular-nums">{eventDate}</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </WorkspaceShell>
  )
}


function TotalRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className={strong ? 'font-semibold tabular-nums text-foreground' : 'font-medium tabular-nums text-foreground'}>
        {value}
      </span>
    </div>
  )
}
