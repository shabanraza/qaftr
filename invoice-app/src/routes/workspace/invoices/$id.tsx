import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { documentNumber, isNote } from '#/lib/zatca/document-kind'
import { useEffect, useRef, useState } from 'react'
import { Spinner } from '#/components/ui/spinner'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTRPC } from '#/integrations/trpc/react'
import { track } from '#/lib/analytics/track'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'
import { NewDocumentButton, WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { ZatcaInvoicePanel } from '#/components/workspace/ZatcaInvoicePanel'
import type { NoteInput } from '#/components/workspace/ZatcaNoteForm'
import { formatMoney, getInstantInvoiceCopy } from '#/lib/instant-invoice/copy'
import { downloadInvoicePdf } from '#/lib/instant-invoice/invoice-pdf'
import { DocumentState, retryUnlessNotFound } from '#/components/workspace/DocumentState'
import { DocumentPage } from '#/components/workspace/DocumentActions'
import { DocumentView } from '#/components/workspace/DocumentView'
import { eventsToShow } from '#/lib/workspace/invoice-events'
import { formatDocDate, savedInvoiceType, whatsappMessage, whatsappUrl } from '#/lib/workspace/document-display'
import { downloadText } from '#/lib/workspace/download-text'
import { checkSavedTotals } from '@zatca/shared'
import { savedInvoiceToPdf } from '#/lib/workspace/saved-invoice-pdf'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { WhatsAppIcon } from '#/components/ui/whatsapp-icon'
import { Button } from '#/components/ui/button'
import { trackResendClick, trackSend } from '#/lib/zatca/track-zatca'
import { cn } from '#/lib/utils'
import { renderInvoiceStatus } from '#/lib/workspace/invoice-status'
import { documentBadge, isIssued } from '#/lib/workspace/money-totals'

export const Route = createFileRoute('/workspace/invoices/$id')({
  validateSearch: marketingSearchSchema,
  loader: async ({ context, params }) => {
    if (typeof window === 'undefined') return

    void Promise.all([
      context.queryClient.prefetchQuery(context.trpc.invoices.get.queryOptions({ id: params.id }, { retry: retryUnlessNotFound })),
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
  const {
    data: invoice,
    isPending,
    error,
    refetch,
  } = useQuery(trpc.invoices.get.queryOptions({ id }, { retry: retryUnlessNotFound }))
  const { data: events } = useQuery(trpc.invoices.getEvents.queryOptions({ invoiceId: id }))

  const statusMutation = useMutation({
    ...trpc.invoices.updateStatus.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries(trpc.invoices.get.queryFilter({ id }))
      void queryClient.invalidateQueries(trpc.invoices.list.queryFilter())
      void queryClient.invalidateQueries(trpc.invoices.getEvents.queryFilter({ invoiceId: id }))
    },
  })

  const { data: zatcaStatus, isLoading: zatcaLoading } = useQuery(trpc.zatca.status.queryOptions())
  const refreshInvoice = () => {
    void queryClient.invalidateQueries(trpc.invoices.get.queryFilter({ id }))
    void queryClient.invalidateQueries(trpc.invoices.list.queryFilter())
    void queryClient.invalidateQueries(trpc.zatca.status.queryFilter())
  }
  const issueMutation = useMutation({ ...trpc.zatca.issueInvoice.mutationOptions(), onSettled: refreshInvoice })
  const retryMutation = useMutation({ ...trpc.zatca.retrySubmission.mutationOptions(), onSettled: refreshInvoice })
  const xmlMutation = useMutation(trpc.zatca.xml.mutationOptions())
  const totalsMutation = useMutation({ ...trpc.invoices.recalculate.mutationOptions(), onSettled: refreshInvoice })
  // A saved invoice of a connected business is queued: send it as soon as it is shown, once.
  const autoSent = useRef<string | null>(null)
  const env = zatcaStatus?.env ?? null
  /** Runs a send and records its result in analytics. */
  function send<T extends { status: string }>(run: () => Promise<T>, trigger: 'automatic' | 'manual' = 'manual', kind = invoice?.zatcaKind ?? null) {
    return env && invoice ? trackSend({ env, type: savedInvoiceType(invoice), kind, trigger }, run) : run()
  }
  function resend<T extends { status: string }>(run: () => Promise<T>) {
    if (env && invoice) trackResendClick({ env, type: savedInvoiceType(invoice), kind: invoice.zatcaKind })
    return send(run)
  }
  const sendNow = !zatcaLoading && invoice?.zatcaStatus === 'queued' && new Date(invoice.issueDate) <= new Date()
  useEffect(() => {
    if (!sendNow || autoSent.current === id) return
    autoSent.current = id
    // The panel shows what went wrong.
    send(() => issueMutation.mutateAsync({ invoiceId: id }), 'automatic').catch(() => {})
  })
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
          title: 'تفاصيل الفاتورة',
          back: 'الفواتير',
          loading: 'جاري التحميل…',
          markPaid: 'تعليم كمدفوعة',
          markIssued: 'تعليم كصادرة',
          markUnpaid: 'إلغاء الدفع',
          taxInvoice: 'فاتورة ضريبية',
          simplifiedTaxInvoice: 'فاتورة ضريبية مبسطة',
          creditNote: 'إشعار دائن',
          debitNote: 'إشعار مدين',
          forInvoice: 'للفاتورة',
          shareVia: 'مشاركة عبر',
          whatsapp: 'واتساب',
          walkIn: 'بيع مباشر',
          due: 'تاريخ الاستحقاق',
          statusFailed: 'تعذر تحديث الحالة. حاول مرة أخرى.',
          timeline: 'سجل الفاتورة',
          created: 'تم إنشاء الفاتورة',
          reminder_sent: 'تمت المشاركة عبر واتساب',
          reminder_emailed: 'أُرسل تذكير بالدفع إلى بريد العميل',
          status_changed: 'تغيرت الحالة إلى',
        }
      : {
          title: 'Invoice detail',
          back: 'Invoices',
          loading: 'Loading…',
          markPaid: 'Mark as paid',
          markIssued: 'Mark as issued',
          markUnpaid: 'Mark as unpaid',
          taxInvoice: 'Tax invoice',
          simplifiedTaxInvoice: 'Simplified tax invoice',
          creditNote: 'Credit note',
          debitNote: 'Debit note',
          forInvoice: 'For invoice',
          shareVia: 'Share via',
          whatsapp: 'WhatsApp',
          walkIn: 'Walk-in sale',
          due: 'Due date',
          statusFailed: "Couldn't update the status. Try again.",
          timeline: 'History',
          created: 'Invoice created',
          reminder_sent: 'Shared on WhatsApp',
          reminder_emailed: 'Payment reminder emailed to the customer',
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

  const back = (
    <Button asChild size="sm" variant="outline">
      <Link to="/workspace/invoices" search={search}>
        {copy.back}
      </Link>
    </Button>
  )

  if (!invoice) {
    return (
      <WorkspaceShell lang={lang} active="invoices" title={copy.title} parent={{ to: '/workspace/invoices', label: copy.back }}>
        <DocumentState lang={lang} kind="invoice" isPending={isPending} error={error} onRetry={() => void refetch()} back={back} />
      </WorkspaceShell>
    )
  }

  const payable = !isNote(invoice.zatcaKind)
  const paid = invoice.status === 'paid'
  // A draft is issued first: until then it is in no total or report.
  const draft = !isIssued(invoice)
  const log = eventsToShow(events)
  const connected = Boolean(zatcaStatus?.unit && !zatcaStatus.gate)
  const held = invoice.zatcaHold
  // Totals ZATCA would refuse. Only a halala of old VAT rounding can be corrected, and not once paid.
  const totals = payable && !invoice.locked ? checkSavedTotals(invoice, invoice.lineItems) : null
  const newTotal = totals?.kind === 'vat-rounding' && !paid ? formatMoney(totals.total, lang) : null
  const totalsProblem =
    totals?.kind === 'line-totals' ? 'LINE_TOTALS_MISMATCH' : totals?.kind === 'vat-rounding' && paid ? 'INVOICE_TOTALS_MISMATCH' : null

  return (
    <WorkspaceShell
      lang={lang}
      active="invoices"
      title={`${documentNumber(invoice.seqNumber, invoice.zatcaKind)} · ${formatDocDate(invoice.documentDate, lang)}`}
      parent={{ to: '/workspace/invoices', label: copy.back }}
      actions={<NewDocumentButton kind="invoice" lang={lang} />}
    >
      <DocumentPage
        lang={lang}
        actions={
          <>
            {payable && paid ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate({ id: invoice.id, status: 'unpaid' })}
              >
                {statusMutation.isPending ? <Spinner className="size-4" /> : null}
                {copy.markUnpaid}
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label={`${copy.shareVia} ${copy.whatsapp}`}
              disabled={held}
              onClick={() => handleWhatsAppShare()}
            >
              <WhatsAppIcon className="size-5" />
              {/* Only the icon on phones, so the actions fit on one row. */}
              <span className="max-sm:hidden">
                {copy.shareVia} {copy.whatsapp}
              </span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={payable && !paid ? 'outline' : 'default'}
              disabled={downloading || held}
              onClick={() => void handleDownload()}
            >
              {downloading ? copy.loading : toolCopy.downloadPdf}
            </Button>
            {payable && !paid ? (
              <Button
                type="button"
                size="sm"
                className="qaftr-btn-primary"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate({ id: invoice.id, status: draft ? 'unpaid' : 'paid' })}
              >
                {statusMutation.isPending ? <Spinner className="size-4" /> : null}
                {draft ? copy.markIssued : copy.markPaid}
              </Button>
            ) : null}
          </>
        }
      >
      {downloadError || statusMutation.isError ? (
        <Alert variant="destructive">
          <AlertDescription>{downloadError ?? copy.statusFailed}</AlertDescription>
        </Alert>
      ) : null}

      <DocumentView
        lang={lang}
        status={payable ? documentBadge(invoice, lang) : null}
        type={
          invoice.zatcaKind === 'credit-note'
            ? copy.creditNote
            : invoice.zatcaKind === 'debit-note'
              ? copy.debitNote
              : savedInvoiceType(invoice) === 'simplified'
                ? copy.simplifiedTaxInvoice
                : copy.taxInvoice
        }
        reference={
          invoice.original ? (
            <>
              {copy.forInvoice}{' '}
              <Link
                to="/workspace/invoices/$id"
                params={{ id: invoice.original.id }}
                search={search}
                className="font-medium text-foreground underline underline-offset-2"
              >
                {documentNumber(invoice.original.seqNumber, invoice.original.zatcaKind)}
              </Link>
              {invoice.adjustmentReason ? ` · ${invoice.adjustmentReason}` : ''}
            </>
          ) : null
        }
        seller={{
          name: (isArabic ? invoice.business?.nameAr : invoice.business?.nameEn || invoice.business?.nameAr) ?? '—',
          vatNumber: invoice.business?.vatNumber,
        }}
        customer={{ name: invoice.client?.name ?? copy.walkIn, vatNumber: invoice.client?.vatNumber }}
        issueDate={invoice.documentDate}
        enteredDate={invoice.enteredDate}
        poNumber={invoice.poNumber}
        secondDate={invoice.dueDate ? { label: copy.due, value: invoice.dueDate } : null}
        total={invoice.total}
        items={invoice.lineItems}
        subtotal={invoice.subtotal}
        vatAmount={invoice.vatAmount}
      >
        <ZatcaInvoicePanel
          lang={lang}
          invoice={invoice}
          connected={connected}
          env={env}
          allowance={zatcaStatus?.allowance ?? null}
          problem={zatcaStatus?.problem ?? null}
          awaitingClearance={held}
          sending={issueMutation.isPending}
          newTotal={newTotal}
          totalsProblem={totalsProblem}
          onFixTotals={() => totalsMutation.mutateAsync({ id: invoice.id })}
          onXml={async () => {
            const { xml, fileName } = await xmlMutation.mutateAsync({ invoiceId: invoice.id })
            downloadText(fileName, xml, 'application/xml')
          }}
          onIssue={() => (invoice.zatcaStatus === 'rejected' ? resend : send)(() => issueMutation.mutateAsync({ invoiceId: invoice.id }))}
          onRetry={() => resend(() => retryMutation.mutateAsync({ invoiceId: invoice.id }))}
          {...(isNote(invoice.zatcaKind)
            ? {}
            : {
                onNote: (input: NoteInput) => send(() => noteMutation.mutateAsync({ invoiceId: invoice.id, ...input }), 'manual', input.kind),
                originalLines: invoice.lineItems.map((l) => ({ description: l.description, qty: l.qty, unitPrice: l.unitPrice })),
              })}
        />

        {log.length ? (
          <section aria-label={copy.timeline} className="border-t border-border pt-4">
            <ul className="relative ms-2 space-y-5 border-s border-border ps-4">
              {log.map((evt) => {
                const eventDate = `${formatDocDate(evt.createdAt, lang)} · ${new Date(evt.createdAt).toLocaleTimeString(
                  isArabic ? 'ar-SA' : 'en-SA',
                  { timeStyle: 'short', timeZone: 'Asia/Riyadh' },
                )}`
                let iconColor = 'bg-primary'
                let eventLabel = evt.notes
                // Stored as "Status changed from unpaid to paid."
                const newStatus = /to (\w+)\.$/.exec(evt.notes ?? '')?.[1]
                if (evt.type === 'created') {
                  iconColor = 'bg-green-800'
                  eventLabel = copy.created
                } else if (evt.type === 'reminder_sent') {
                  eventLabel = evt.channel === 'email' ? copy.reminder_emailed : copy.reminder_sent
                } else if (evt.type === 'status_changed') {
                  iconColor = 'bg-orange-800'
                  eventLabel = newStatus ? `${copy.status_changed} ${renderInvoiceStatus(newStatus, lang)}` : copy.status_changed
                }

                return (
                  <li key={evt.id} className="relative">
                    <span aria-hidden className={cn('absolute -start-[21px] top-1.5 size-2.5 rounded-full ring-4 ring-card', iconColor)} />
                    <div className="flex flex-col gap-1 text-xs sm:flex-row sm:items-start sm:justify-between">
                      <span className="font-semibold text-foreground">{eventLabel}</span>
                      <span className="tabular-nums text-muted-foreground">{eventDate}</span>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        ) : null}
      </DocumentView>
      </DocumentPage>
    </WorkspaceShell>
  )
}
