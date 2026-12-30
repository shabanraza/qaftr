import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { documentNumber } from '#/lib/zatca/document-kind'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authClient } from '#/lib/auth-client'
import { buildSignedOutRedirect } from '#/lib/auth-guard'
import { ClientAuthGuard } from '#/components/auth/ClientAuthGuard'
import { useTRPC } from '#/integrations/trpc/react'
import { MarketingLayout } from '#/components/marketing/MarketingLayout'
import { langDir, marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'
import { formatMoney, getInstantInvoiceCopy } from '#/lib/instant-invoice/copy'
import { downloadInvoicePdf } from '#/lib/instant-invoice/invoice-pdf'
import { formatDocDate, savedInvoiceType } from '#/lib/workspace/document-display'
import { savedInvoiceToPdf } from '#/lib/workspace/saved-invoice-pdf'
import { invoiceStatusTone, renderInvoiceStatus } from '#/lib/workspace/invoice-status'
import { cn } from '#/lib/utils'
import { Spinner } from '#/components/ui/spinner'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Alert, AlertDescription } from '#/components/ui/alert'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import { Separator } from '#/components/ui/separator'
import { zatcaBadge, zatcaStatusCopy } from '#/lib/zatca/status-copy'
import { SavedInvoiceNotice } from '#/components/instant-invoice/SavedInvoiceNotice'
import { z } from 'zod'
import { Skeleton } from '#/components/ui/skeleton'

const searchSchema = marketingSearchSchema.extend({
  // Set by the instant invoice tool right after a save.
  saved: z.coerce.number().int().optional().catch(undefined),
  /** Number on the PDF downloaded before saving, when the account gave another. */
  pdf: z.coerce.number().int().positive().optional().catch(undefined),
})

export const Route = createFileRoute('/invoices/$id')({
  validateSearch: searchSchema,
  beforeLoad: async ({ search, location }) => {
    if (typeof window === 'undefined') return

    const session = await authClient.getSession()
    if (!session.data?.user) {
      throw redirect(buildSignedOutRedirect(search, location.pathname))
    }
  },
  loader: async ({ context, params }) => {
    if (typeof window === 'undefined') return

    await context.queryClient.ensureQueryData(context.trpc.invoices.get.queryOptions({ id: params.id }))
  },
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    return buildMarketingHead({
      title: lang === 'ar' ? 'تفاصيل الفاتورة — قافتر' : 'Invoice detail — Qaftr',
      description: lang === 'ar' ? 'عرض وتحميل فاتورتك المحفوظة.' : 'View and download your saved invoice.',
      path: '/invoices',
      lang,
    })
  },
  component: () => (
    <ClientAuthGuard>
      <InvoiceDetailPage />
    </ClientAuthGuard>
  ),
})

function InvoiceDetailPage() {
  const { id } = Route.useParams()
  const { lang: searchLang, saved, pdf } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const dir = langDir(lang)
  const toolCopy = getInstantInvoiceCopy(lang)
  const trpc = useTRPC()
  const queryClient = useQueryClient()

  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const { data: invoice, isLoading } = useQuery(trpc.invoices.get.queryOptions({ id }))

  const statusMutation = useMutation({
    ...trpc.invoices.updateStatus.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries(trpc.invoices.get.queryFilter({ id }))
      void queryClient.invalidateQueries(trpc.invoices.list.queryFilter())
    },
  })

  const copy =
    lang === 'ar'
      ? {
          back: '← فواتيري',
          loading: 'جاري التحميل…',
          taxInvoice: 'فاتورة ضريبية',
          simplifiedTaxInvoice: 'فاتورة ضريبية مبسطة',
          walkIn: 'بيع مباشر',
          issued: 'صدرت',
          entered: 'التاريخ الذي أدخلته:',
          subtotal: 'الإجمالي قبل الضريبة',
          vat: 'ضريبة 15٪',
          total: 'الإجمالي',
          statusFailed: 'تعذر تحديث الحالة. حاول مرة أخرى.',
          markPaid: 'تعليم كمدفوعة',
          clearFirst: 'لا تُسلّم هذه الفاتورة للعميل قبل أن تعتمدها الهيئة.',
          openInWorkspace: 'افتحها في مساحة العمل',
        }
      : {
          back: '← My invoices',
          loading: 'Loading…',
          taxInvoice: 'Tax invoice',
          simplifiedTaxInvoice: 'Simplified tax invoice',
          walkIn: 'Walk-in sale',
          issued: 'Issued',
          entered: 'Date you entered:',
          subtotal: 'Subtotal',
          vat: 'VAT 15%',
          total: 'Total',
          statusFailed: "Couldn't update the status. Try again.",
          markPaid: 'Mark as paid',
          clearFirst: 'Do not give this invoice to the customer before ZATCA clears it.',
          openInWorkspace: 'Open it in the workspace',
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
    <MarketingLayout lang={lang}>
      <div dir={dir} lang={lang} className="mx-auto max-w-3xl px-5 py-12 md:px-8">
        <Button variant="link" className="h-auto p-0" asChild>
          <Link
            to="/invoices"
            search={lang === 'en' ? { lang: 'en' } : {}}
            className="no-underline"
          >
            {copy.back}
          </Link>
        </Button>

        {saved === 1 ? <SavedInvoiceNotice lang={lang} number={invoice?.seqNumber} pdfNumber={pdf} /> : null}

        {isLoading || !invoice ? (
          <div className="mt-8 flex flex-col gap-3">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        ) : (
          <>
            {downloadError ? (
              <Alert variant="destructive" className="mt-6">
                <AlertDescription>{downloadError}</AlertDescription>
              </Alert>
            ) : null}
            {zatcaBadge(invoice, lang) || invoice.zatcaHold ? (
              <Alert className="mt-6">
                <AlertDescription>
                  <p>
                    {zatcaStatusCopy(invoice.zatcaStatus, invoice.zatcaTest)[lang]}.{' '}
                    {invoice.zatcaHold ? `${copy.clearFirst} ` : ''}
                    <Link
                      to="/workspace/invoices/$id"
                      params={{ id: invoice.id }}
                      search={lang === 'en' ? { lang: 'en' } : {}}
                      className="font-semibold text-primary underline underline-offset-2"
                    >
                      {copy.openInWorkspace}
                    </Link>
                  </p>
                </AlertDescription>
              </Alert>
            ) : null}
          <Card className="mt-6 gap-4 py-6">
            <CardHeader className="px-6 pb-0">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">{savedInvoiceType(invoice) === 'simplified' ? copy.simplifiedTaxInvoice : copy.taxInvoice}</p>
                  <CardTitle className="mt-1 text-2xl text-primary">
                    <h1>{documentNumber(invoice.seqNumber, invoice.zatcaKind)}</h1>
                  </CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {(lang === 'ar' ? invoice.business?.nameAr : invoice.business?.nameEn || invoice.business?.nameAr) ?? '—'}
                    {' · '}
                    {invoice.client?.name ?? copy.walkIn}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {copy.issued} {formatDocDate(invoice.documentDate, lang)}
                    {invoice.enteredDate ? ` · ${copy.entered} ${formatDocDate(invoice.enteredDate, lang)}` : null}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <p className="text-xl font-bold text-foreground tabular-nums">
                    {formatMoney(invoice.total, lang)}
                  </p>
                  <Badge className={cn('border', invoiceStatusTone[invoice.status] ?? invoiceStatusTone.draft)} variant="outline">
                    {renderInvoiceStatus(invoice.status, lang)}
                  </Badge>
                </div>
              </div>
            </CardHeader>

            <CardContent className="px-6">
              <Separator className="mb-4" />
              <ul className="flex flex-col gap-2">
                {invoice.lineItems.map((item) => (
                  <li key={item.id} className="flex justify-between gap-3 text-sm text-muted-foreground">
                    <span className="min-w-0">
                      <span className="block text-foreground">{item.description}</span>
                      <span className="mt-0.5 block text-xs tabular-nums">
                        {Number(item.qty)} × {formatMoney(item.unitPrice, lang, '')}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-foreground">
                      {formatMoney(item.lineTotal, lang, '')}
                    </span>
                  </li>
                ))}
              </ul>
              <Separator className="my-4" />
              <dl className="ms-auto flex w-full max-w-sm flex-col gap-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{copy.subtotal}</dt>
                  <dd className="tabular-nums text-foreground">{formatMoney(invoice.subtotal, lang)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{copy.vat}</dt>
                  <dd className="tabular-nums text-foreground">{formatMoney(invoice.vatAmount, lang)}</dd>
                </div>
                <div className="flex justify-between gap-4 font-semibold text-foreground">
                  <dt>{copy.total}</dt>
                  <dd className="tabular-nums">{formatMoney(invoice.total, lang)}</dd>
                </div>
              </dl>
            </CardContent>

            <CardFooter className="flex flex-wrap gap-2 px-6">
              <Button type="button" disabled={downloading || invoice.zatcaHold} onClick={() => void handleDownload()}>
                {downloading ? copy.loading : toolCopy.downloadPdf}
              </Button>
              {invoice.status !== 'paid' ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={statusMutation.isPending}
                  onClick={() => statusMutation.mutate({ id: invoice.id, status: 'paid' })}
                >
                  {statusMutation.isPending ? <Spinner className="size-4" /> : null}
                  {copy.markPaid}
                </Button>
              ) : null}
              {statusMutation.isError ? (
                <p role="alert" className="w-full text-sm text-destructive">
                  {copy.statusFailed}
                </p>
              ) : null}
            </CardFooter>
          </Card>
          </>
        )}
      </div>
    </MarketingLayout>
  )
}
