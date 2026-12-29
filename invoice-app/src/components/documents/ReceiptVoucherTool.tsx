import { useDeferredValue, useMemo } from 'react'
import { amountInArabicWords, amountInEnglishWords, parseLocaleDecimal, validateReceiptVoucher } from '@zatca/shared'
import type { ReceiptPaymentMethod } from '@zatca/shared'
import { track } from '#/lib/analytics/track'
import { langDir } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'
import { todayInSaudi } from '#/lib/sa/format'
import { getDocumentCopy } from '#/lib/documents/copy'
import { buildReceiptHtml } from '#/lib/documents/document-html'
import { createEmptyReceiptDraft } from '#/lib/documents/draft'
import type { ReceiptDraft } from '#/lib/documents/draft'
import { RadioCards, Section, TextField } from '#/components/invoice-kit/FormKit'
import { FieldRow } from '#/components/tools/ToolKit'
import {
  DocumentShell,
  defaultOutputLang,
  formatSar,
  safeFilePart,
  useDocumentDownload,
  useDocumentDraft,
} from './DocumentShell'

export function ReceiptVoucherTool({ lang }: { lang: MarketingLang }) {
  const copy = getDocumentCopy(lang)['receipt-voucher']
  const [draft, setDraft] = useDocumentDraft('receipt-voucher', (today) =>
    createEmptyReceiptDraft(today, defaultOutputLang(lang)),
  )
  const dl = useDocumentDownload()
  const validation = useMemo(() => validateReceiptVoucher(draft), [draft])
  const previewDraft = useDeferredValue(draft)
  const previewHtml = useMemo(() => buildReceiptHtml(previewDraft), [previewDraft])

  const arWords = amountInArabicWords(draft.amount, 'SAR')
  const enWords = amountInEnglishWords(draft.amount, 'SAR')
  const hasAmount = draft.amount.trim() !== '' && arWords !== null
  const amountNumber = hasAmount ? parseLocaleDecimal(draft.amount.trim()) : 0

  const update = (patch: Partial<ReceiptDraft>) => {
    dl.setStatus('idle')
    setDraft((d) => ({ ...d, ...patch }))
  }

  const download = () =>
    void dl.download({
      valid: validation.valid,
      html: () => buildReceiptHtml(draft, { forPdf: true }),
      filename: `qaftr-receipt-voucher-${safeFilePart(draft.number) || draft.date}.pdf`,
      title: `Receipt Voucher ${draft.number.trim()}`,
      onSuccess: () =>
        track('document_pdf_download', {
          tool: 'receipt_voucher',
          output_lang: draft.outputLang,
          currency: 'SAR',
          payment_method: draft.paymentMethod,
        }),
    })

  const methods: ReadonlyArray<readonly [ReceiptPaymentMethod, string]> = [
    ['cash', copy.methods.cash],
    ['bank_transfer', copy.methods.bank_transfer],
    ['cheque', copy.methods.cheque],
    ['card', copy.methods.card],
  ]

  const form = (
    <>
      <Section legend={copy.issuerTitle}>
        <FieldRow cols={3}>
          <TextField id="rv-issuer" label={copy.issuerName} hint={copy.issuerHint} value={draft.issuerName} onChange={(issuerName) => update({ issuerName })} />
          <TextField id="rv-number" label={copy.number} value={draft.number} onChange={(number) => update({ number })} ltr />
          <TextField id="rv-date" label={copy.date} type="date" value={draft.date} onChange={(date) => update({ date })} ltr />
        </FieldRow>
      </Section>
      <Section legend={copy.formTitle}>
        <FieldRow cols={2}>
          <TextField id="rv-from" label={copy.receivedFrom} value={draft.receivedFrom} onChange={(receivedFrom) => update({ receivedFrom })} />
          <TextField id="rv-amount" label={copy.amount} hint={copy.amountHint} value={draft.amount} onChange={(amount) => update({ amount })} ltr inputMode="decimal" />
        </FieldRow>
        <RadioCards<ReceiptPaymentMethod>
          dir={langDir(lang)}
          name="rv-method"
          legend={copy.paymentMethod}
          options={methods}
          value={draft.paymentMethod}
          onChange={(paymentMethod) => update({ paymentMethod })}
        />
        {draft.paymentMethod === 'cheque' ? (
          <FieldRow cols={2} pairs>
            <TextField id="rv-cheque" label={copy.chequeNumber} value={draft.chequeNumber} onChange={(chequeNumber) => update({ chequeNumber })} ltr />
            <TextField id="rv-bank" label={copy.bank} value={draft.bankName} onChange={(bankName) => update({ bankName })} />
          </FieldRow>
        ) : draft.paymentMethod === 'bank_transfer' ? (
          <TextField id="rv-bank" label={copy.bankOptional} value={draft.bankName} onChange={(bankName) => update({ bankName })} />
        ) : null}
        <FieldRow cols={2}>
          <TextField id="rv-purpose" label={copy.purpose} value={draft.purpose} onChange={(purpose) => update({ purpose })} multiline />
          <TextField id="rv-receiver" label={copy.receiverName} hint={copy.receiverHint} value={draft.receiverName} onChange={(receiverName) => update({ receiverName })} />
        </FieldRow>
      </Section>
    </>
  )

  return (
    <DocumentShell
      lang={lang}
      kind="receipt-voucher"
      status={dl.status}
      issues={dl.showIssues && !validation.valid ? validation.issues.map((i) => copy.issues[i.code]) : null}
      alertRef={dl.alertRef}
      form={form}
      outputLang={draft.outputLang}
      onOutputLangChange={(outputLang) => update({ outputLang })}
      amountWords={
        hasAmount && arWords && enWords ? { label: copy.amountInWords, ar: arWords, en: enWords } : { empty: copy.amountWordsEmpty }
      }
      notice={<p>{copy.notTaxInvoice}</p>}
      previewHtml={previewHtml}
      totalLabel={copy.amount}
      totalText={formatSar(amountNumber, lang)}
      onDownload={download}
      onClear={() => {
        dl.reset()
        setDraft((d) => createEmptyReceiptDraft(todayInSaudi(), d.outputLang))
      }}
    />
  )
}
