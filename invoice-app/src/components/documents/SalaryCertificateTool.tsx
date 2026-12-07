import { useDeferredValue, useMemo } from 'react'
import {
  amountInArabicWords,
  amountInEnglishWords,
  computeSalaryCertificateTotals,
  validateSalaryCertificate,
} from '@zatca/shared'
import { track } from '#/lib/analytics/track'
import type { MarketingLang } from '#/lib/marketing/lang'
import { todayInSaudi } from '#/lib/sa/format'
import { getDocumentCopy } from '#/lib/documents/copy'
import { buildSalaryCertificateHtml } from '#/lib/documents/document-html'
import { createEmptySalaryCertificateDraft } from '#/lib/documents/draft'
import type { SalaryCertificateDraft } from '#/lib/documents/draft'
import { Section, TextField } from '#/components/invoice-kit/FormKit'
import {
  DocumentShell,
  OutputLangPicker,
  defaultOutputLang,
  formatSar,
  safeFilePart,
  useDocumentDownload,
  useDocumentDraft,
} from './DocumentShell'

export function SalaryCertificateTool({ lang }: { lang: MarketingLang }) {
  const copy = getDocumentCopy(lang)['salary-certificate']
  const [draft, setDraft] = useDocumentDraft('salary-certificate', (today) =>
    createEmptySalaryCertificateDraft(today, defaultOutputLang(lang)),
  )
  const dl = useDocumentDownload()
  const validation = useMemo(() => validateSalaryCertificate(draft), [draft])
  const previewDraft = useDeferredValue(draft)
  const previewHtml = useMemo(() => buildSalaryCertificateHtml(previewDraft), [previewDraft])

  const totals = computeSalaryCertificateTotals(draft)
  const hasTotal = Number(totals.total) > 0
  const arWords = hasTotal ? amountInArabicWords(totals.total, 'SAR') : null
  const enWords = hasTotal ? amountInEnglishWords(totals.total, 'SAR') : null

  const update = (patch: Partial<SalaryCertificateDraft>) => {
    dl.setStatus('idle')
    setDraft((d) => ({ ...d, ...patch }))
  }

  const download = () =>
    void dl.download({
      valid: validation.valid,
      html: () => buildSalaryCertificateHtml(draft, { forPdf: true }),
      filename: `qaftr-salary-certificate-${safeFilePart(draft.reference) || draft.date}.pdf`,
      title: `Salary Certificate ${draft.reference.trim()}`.trim(),
      // categories only: no names, ID numbers or amounts
      onSuccess: () =>
        track('document_pdf_download', {
          tool: 'salary_certificate',
          output_lang: draft.outputLang,
          currency: 'SAR',
        }),
    })

  const form = (
    <>
      <OutputLangPicker lang={lang} name="sc-output" value={draft.outputLang} onChange={(outputLang) => update({ outputLang })} />
      <Section legend={copy.companyTitle}>
        <TextField id="sc-company" label={copy.companyName} value={draft.companyName} onChange={(companyName) => update({ companyName })} />
        <TextField id="sc-address" label={copy.companyAddress} hint={copy.companyAddressHint} value={draft.companyAddress} onChange={(companyAddress) => update({ companyAddress })} />
        <TextField id="sc-cr" label={copy.crNumber} hint={copy.crHint} value={draft.crNumber} onChange={(crNumber) => update({ crNumber })} ltr inputMode="numeric" />
      </Section>
      <Section legend={copy.letterTitle}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="sc-reference" label={copy.reference} hint={copy.referenceHint} value={draft.reference} onChange={(reference) => update({ reference })} ltr />
          <TextField id="sc-date" label={copy.date} type="date" value={draft.date} onChange={(date) => update({ date })} ltr />
        </div>
        <TextField id="sc-to" label={copy.addressedTo} hint={copy.addressedToHint} value={draft.addressedTo} onChange={(addressedTo) => update({ addressedTo })} />
      </Section>
      <Section legend={copy.employeeTitle}>
        <TextField id="sc-employee" label={copy.employeeName} value={draft.employeeName} onChange={(employeeName) => update({ employeeName })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="sc-id" label={copy.idNumber} hint={copy.idHint} value={draft.idNumber} onChange={(idNumber) => update({ idNumber })} ltr inputMode="numeric" />
          <TextField id="sc-nationality" label={copy.nationality} value={draft.nationality} onChange={(nationality) => update({ nationality })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="sc-job" label={copy.jobTitle} value={draft.jobTitle} onChange={(jobTitle) => update({ jobTitle })} />
          <TextField id="sc-joining" label={copy.joiningDate} type="date" value={draft.joiningDate} onChange={(joiningDate) => update({ joiningDate })} ltr />
        </div>
      </Section>
      <Section legend={copy.salaryTitle}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="sc-basic" label={copy.basicSalary} value={draft.basicSalary} onChange={(basicSalary) => update({ basicSalary })} ltr inputMode="decimal" />
          <TextField id="sc-housing" label={copy.housingAllowance} value={draft.housingAllowance} onChange={(housingAllowance) => update({ housingAllowance })} ltr inputMode="decimal" />
          <TextField id="sc-transport" label={copy.transportAllowance} value={draft.transportAllowance} onChange={(transportAllowance) => update({ transportAllowance })} ltr inputMode="decimal" />
          <TextField id="sc-other" label={copy.otherAllowances} value={draft.otherAllowances} onChange={(otherAllowances) => update({ otherAllowances })} ltr inputMode="decimal" />
        </div>
      </Section>
      <Section legend={copy.signatoryTitle} hint={copy.signatoryHint}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="sc-signatory" label={copy.signatoryName} value={draft.signatoryName} onChange={(signatoryName) => update({ signatoryName })} />
          <TextField id="sc-signatory-role" label={copy.signatoryRole} value={draft.signatoryRole} onChange={(signatoryRole) => update({ signatoryRole })} />
        </div>
      </Section>
    </>
  )

  const summary = (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="font-medium text-foreground">{copy.total}</span>
        <span
          className="break-all font-[family-name:var(--font-qaftr-display)] text-2xl font-bold tabular-nums text-[var(--qaftr-gold-ink)]"
          data-testid="doc-total"
        >
          {formatSar(totals.total, lang)}
        </span>
      </div>
      <div data-testid="doc-amount-words" className="rounded-lg bg-muted/40 p-3">
        {arWords && enWords ? (
          <>
            <p className="text-xs text-muted-foreground">{copy.amountInWords}</p>
            <p lang="ar" dir="rtl" className="font-semibold text-foreground">{arWords}</p>
            <p className="mt-2 text-xs text-muted-foreground">{copy.amountInWordsEn}</p>
            <p lang="en" dir="ltr" className="font-semibold text-foreground">{enWords}</p>
          </>
        ) : (
          <p className="text-muted-foreground">{copy.amountWordsEmpty}</p>
        )}
      </div>
    </div>
  )

  return (
    <DocumentShell
      lang={lang}
      kind="salary-certificate"
      status={dl.status}
      issues={dl.showIssues && !validation.valid ? validation.issues.map((i) => copy.issues[i.code]) : null}
      alertRef={dl.alertRef}
      form={form}
      summary={summary}
      notice={<p>{copy.notice}</p>}
      previewHtml={previewHtml}
      totalLabel={copy.total}
      totalText={formatSar(totals.total, lang)}
      onDownload={download}
      onClear={() => {
        dl.reset()
        setDraft((d) => createEmptySalaryCertificateDraft(todayInSaudi(), d.outputLang))
      }}
    />
  )
}
