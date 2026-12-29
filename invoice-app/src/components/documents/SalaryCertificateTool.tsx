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
import { FieldRow } from '#/components/tools/ToolKit'
import {
  DocumentShell,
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
      <Section legend={copy.employeeTitle}>
        <FieldRow cols={3}>
          <TextField id="sc-employee" label={copy.employeeName} value={draft.employeeName} onChange={(employeeName) => update({ employeeName })} />
          <TextField id="sc-id" label={copy.idNumber} hint={copy.idHint} value={draft.idNumber} onChange={(idNumber) => update({ idNumber })} ltr inputMode="numeric" />
          <TextField id="sc-nationality" label={copy.nationality} value={draft.nationality} onChange={(nationality) => update({ nationality })} />
          <TextField id="sc-job" label={copy.jobTitle} value={draft.jobTitle} onChange={(jobTitle) => update({ jobTitle })} />
          <TextField id="sc-joining" label={copy.joiningDate} type="date" value={draft.joiningDate} onChange={(joiningDate) => update({ joiningDate })} ltr />
        </FieldRow>
      </Section>
      <Section legend={copy.salaryTitle}>
        <FieldRow cols={4} pairs>
          <TextField id="sc-basic" label={copy.basicSalary} value={draft.basicSalary} onChange={(basicSalary) => update({ basicSalary })} ltr inputMode="decimal" />
          <TextField id="sc-housing" label={copy.housingAllowance} value={draft.housingAllowance} onChange={(housingAllowance) => update({ housingAllowance })} ltr inputMode="decimal" />
          <TextField id="sc-transport" label={copy.transportAllowance} value={draft.transportAllowance} onChange={(transportAllowance) => update({ transportAllowance })} ltr inputMode="decimal" />
          <TextField id="sc-other" label={copy.otherAllowances} value={draft.otherAllowances} onChange={(otherAllowances) => update({ otherAllowances })} ltr inputMode="decimal" />
        </FieldRow>
      </Section>
      <Section legend={copy.companyTitle}>
        <FieldRow cols={3}>
          <TextField id="sc-company" label={copy.companyName} value={draft.companyName} onChange={(companyName) => update({ companyName })} />
          <TextField id="sc-address" label={copy.companyAddress} hint={copy.companyAddressHint} value={draft.companyAddress} onChange={(companyAddress) => update({ companyAddress })} />
          <TextField id="sc-cr" label={copy.crNumber} hint={copy.crHint} value={draft.crNumber} onChange={(crNumber) => update({ crNumber })} ltr inputMode="numeric" />
        </FieldRow>
      </Section>
      <Section legend={copy.letterTitle}>
        <FieldRow cols={3}>
          <TextField id="sc-reference" label={copy.reference} hint={copy.referenceHint} value={draft.reference} onChange={(reference) => update({ reference })} ltr />
          <TextField id="sc-date" label={copy.date} type="date" value={draft.date} onChange={(date) => update({ date })} ltr />
          <TextField id="sc-to" label={copy.addressedTo} hint={copy.addressedToHint} value={draft.addressedTo} onChange={(addressedTo) => update({ addressedTo })} />
        </FieldRow>
      </Section>
      <Section legend={copy.signatoryTitle} hint={copy.signatoryHint}>
        <FieldRow cols={2}>
          <TextField id="sc-signatory" label={copy.signatoryName} value={draft.signatoryName} onChange={(signatoryName) => update({ signatoryName })} />
          <TextField id="sc-signatory-role" label={copy.signatoryRole} value={draft.signatoryRole} onChange={(signatoryRole) => update({ signatoryRole })} />
        </FieldRow>
      </Section>
    </>
  )

  return (
    <DocumentShell
      lang={lang}
      kind="salary-certificate"
      status={dl.status}
      issues={dl.showIssues && !validation.valid ? validation.issues.map((i) => copy.issues[i.code]) : null}
      alertRef={dl.alertRef}
      form={form}
      outputLang={draft.outputLang}
      onOutputLangChange={(outputLang) => update({ outputLang })}
      amountWords={
        arWords && enWords ? { label: copy.amountInWords, ar: arWords, en: enWords } : { empty: copy.amountWordsEmpty }
      }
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
