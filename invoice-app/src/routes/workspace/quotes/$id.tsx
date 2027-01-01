import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { getBillingCopy } from '#/lib/billing/copy'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTRPC } from '#/integrations/trpc/react'
import { NewDocumentButton, WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { Button } from '#/components/ui/button'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Spinner } from '#/components/ui/spinner'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'
import { formatDocDate } from '#/lib/workspace/document-display'
import { DocumentState, retryUnlessNotFound } from '#/components/workspace/DocumentState'
import { DocumentPage } from '#/components/workspace/DocumentActions'
import { DocumentView } from '#/components/workspace/DocumentView'
import { DeleteDocumentButton } from '#/components/workspace/DeleteDocumentButton'
import { quoteStatusTone, renderQuoteStatus } from '#/lib/workspace/quote-status'
import { downloadQuotePdf, quoteNumber } from '#/lib/workspace/saved-quote-pdf'
import { getInstantInvoiceCopy } from '#/lib/instant-invoice/copy'
import { track } from '#/lib/analytics/track'

export const Route = createFileRoute('/workspace/quotes/$id')({
  validateSearch: marketingSearchSchema,
  loader: async ({ context, params }) => {
    if (typeof window === 'undefined') return

    void context.queryClient.prefetchQuery(context.trpc.quotes.get.queryOptions({ id: params.id }, { retry: retryUnlessNotFound }))
  },
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    return buildMarketingHead({
      title: lang === 'ar' ? 'تفاصيل عرض السعر — قافتر' : 'Quote Detail — Qaftr',
      description:
        lang === 'ar'
          ? 'عرض وإدارة عرض السعر المحفوظ.'
          : 'View and manage your saved quote details.',
      path: '/workspace/quotes',
      lang,
    })
  },
  component: WorkspaceQuoteDetailPage,
})

function WorkspaceQuoteDetailPage() {
  const { id } = Route.useParams()
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const isArabic = lang === 'ar'
  const navigate = useNavigate()
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const search = lang === 'en' ? { lang: 'en' as const } : {}

  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [limitHit, setLimitHit] = useState(false)
  const [isConverting, setIsConverting] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const pdfCopy = getInstantInvoiceCopy(lang)

  const {
    data: quote,
    isPending,
    error,
    refetch,
  } = useQuery(trpc.quotes.get.queryOptions({ id }, { retry: retryUnlessNotFound }))

  const statusMutation = useMutation({
    ...trpc.quotes.updateStatus.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries(trpc.quotes.get.queryFilter({ id }))
      void queryClient.invalidateQueries(trpc.quotes.list.queryFilter())
    },
  })

  const convertMutation = useMutation({
    ...trpc.quotes.convertToInvoice.mutationOptions(),
    onSuccess: (result) => {
      void queryClient.invalidateQueries(trpc.quotes.get.queryFilter({ id }))
      void queryClient.invalidateQueries(trpc.quotes.list.queryFilter())
      void queryClient.invalidateQueries(trpc.invoices.list.queryFilter())
      void navigate({
        to: '/workspace/invoices/$id',
        params: { id: result.id },
        search,
      })
    },
  })

  const deleteMutation = useMutation({
    ...trpc.quotes.delete.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries(trpc.quotes.list.queryFilter())
      void navigate({ to: '/workspace/quotes', search })
    },
  })

  const handleConvert = async () => {
    setIsConverting(true)
    setErrorMsg(null)
    setLimitHit(false)
    try {
      await convertMutation.mutateAsync({ id })
    } catch (err) {
      if (err instanceof Error && err.message === 'FREE_INVOICE_LIMIT') {
        setLimitHit(true)
        setErrorMsg(pdfCopy.errors.FREE_INVOICE_LIMIT!)
        return
      }
      console.error(err)
      setErrorMsg(isArabic ? 'فشل تحويل عرض السعر إلى فاتورة.' : 'Failed to convert quote to invoice.')
    } finally {
      setIsConverting(false)
    }
  }

  async function handleDownload() {
    if (!quote) return
    setErrorMsg(null)
    setLimitHit(false)
    setDownloading(true)
    try {
      await downloadQuotePdf(quote, lang)
      track('document_pdf_download', { tool: 'quotation', output_lang: lang, currency: 'SAR', line_count: quote.lineItems.length })
    } catch (err) {
      setErrorMsg(pdfCopy.errors[err instanceof Error ? err.message : ''] ?? pdfCopy.errors.PDF_EXPORT_FAILED!)
    } finally {
      setDownloading(false)
    }
  }

  const copy = isArabic
    ? {
        title: 'تفاصيل عرض السعر',
        type: 'عرض سعر',
        back: 'عروض الأسعار',
        convert: 'تحويل إلى فاتورة',
        converting: 'جاري التحويل…',
        convertedLink: 'عرض الفاتورة المرتبطة',
        markPending: 'تعليم كمُرسل',
        accept: 'قبول',
        reject: 'رفض',
        offer: 'العرض',
        validUntil: 'صالح حتى',
        noCustomer: 'بدون عميل',
        unknownBusiness: 'منشأة غير معروفة',
      }
    : {
        title: 'Quote detail',
        type: 'Quote',
        back: 'Quotes',
        convert: 'Convert to invoice',
        converting: 'Converting…',
        convertedLink: 'View linked invoice',
        markPending: 'Mark as sent',
        accept: 'Accept',
        reject: 'Reject',
        offer: 'quote',
        validUntil: 'Valid until',
        noCustomer: 'No customer',
        unknownBusiness: 'Unknown business',
      }

  const back = (
    <Button asChild size="sm" variant="outline">
      <Link to="/workspace/quotes" search={search}>
        {copy.back}
      </Link>
    </Button>
  )

  if (!quote) {
    return (
      <WorkspaceShell lang={lang} active="quotes" title={copy.title} parent={{ to: '/workspace/quotes', label: copy.back }}>
        <DocumentState lang={lang} kind="quote" isPending={isPending} error={error} onRetry={() => void refetch()} back={back} />
      </WorkspaceShell>
    )
  }

  const number = quoteNumber(quote.seqNumber)
  const convertible = quote.status === 'accepted' || quote.status === 'pending' || quote.status === 'draft'

  return (
    <WorkspaceShell
      lang={lang}
      active="quotes"
      title={`${number} · ${formatDocDate(quote.issueDate, lang)}`}
      parent={{ to: '/workspace/quotes', label: copy.back }}
      actions={<NewDocumentButton kind="quote" lang={lang} />}
    >
      <DocumentPage
        lang={lang}
        actions={
          <>
            <DeleteDocumentButton lang={lang} name={number} onDelete={() => deleteMutation.mutateAsync({ id })} />
            {quote.status === 'draft' ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => statusMutation.mutate({ id, status: 'pending' })}
                disabled={statusMutation.isPending}
              >
                {copy.markPending}
              </Button>
            ) : null}
            {quote.status === 'pending' ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-green-800"
                  aria-label={`${copy.accept} ${copy.offer}`}
                  onClick={() => statusMutation.mutate({ id, status: 'accepted' })}
                  disabled={statusMutation.isPending}
                >
                  {copy.accept}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-red-800"
                  aria-label={`${copy.reject} ${copy.offer}`}
                  onClick={() => statusMutation.mutate({ id, status: 'rejected' })}
                  disabled={statusMutation.isPending}
                >
                  {copy.reject}
                </Button>
              </>
            ) : null}
            <Button type="button" size="sm" variant="outline" disabled={downloading} onClick={() => void handleDownload()}>
              {downloading ? <Spinner className="size-4" /> : null}
              {pdfCopy.downloadPdf}
            </Button>
            {convertible ? (
              <Button size="sm" className="qaftr-btn-primary" onClick={handleConvert} disabled={isConverting}>
                {isConverting ? <Spinner className="size-4" /> : null}
                {isConverting ? copy.converting : copy.convert}
              </Button>
            ) : null}
            {quote.status === 'converted' && quote.convertedToInvoiceId ? (
              <Button asChild size="sm" className="qaftr-btn-primary">
                <Link to="/workspace/invoices/$id" params={{ id: quote.convertedToInvoiceId }} search={search}>
                  {copy.convertedLink}
                </Link>
              </Button>
            ) : null}
          </>
        }
      >
      {errorMsg ? (
        <Alert variant="destructive">
          <AlertDescription>
            <p>
              {errorMsg}
              {limitHit ? (
                <>
                  {' '}
                  <Link to="/workspace/billing" search={search} className="font-semibold text-primary underline">
                    {getBillingCopy(lang).upgradeLink}
                  </Link>
                </>
              ) : null}
            </p>
          </AlertDescription>
        </Alert>
      ) : null}

      <DocumentView
        lang={lang}
        status={{ label: renderQuoteStatus(quote.status, lang), tone: quoteStatusTone[quote.status] }}
        type={copy.type}
        seller={{
          name: (isArabic ? quote.business?.nameAr : quote.business?.nameEn || quote.business?.nameAr) ?? copy.unknownBusiness,
          vatNumber: quote.business?.vatNumber,
          address: quote.business?.address,
        }}
        customer={
          quote.client
            ? { name: quote.client.name, vatNumber: quote.client.vatNumber, email: quote.client.email, phone: quote.client.phone }
            : { name: copy.noCustomer }
        }
        issueDate={quote.issueDate}
        secondDate={quote.validUntil ? { label: copy.validUntil, value: quote.validUntil } : null}
        total={quote.total}
        items={quote.lineItems}
        subtotal={quote.subtotal}
        vatAmount={quote.vatAmount}
        notes={quote.notes}
      />
      </DocumentPage>
    </WorkspaceShell>
  )
}
