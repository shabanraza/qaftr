import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithRouter } from '#/test/render-with-router'
import { DOCUMENT_DRAFT_KEYS } from '#/lib/documents/draft'

const spies = vi.hoisted(() => ({
  htmlToPdfBlob: vi.fn(async () => new Blob(['%PDF'])),
  downloadBlob: vi.fn(),
  track: vi.fn(),
}))
vi.mock('#/lib/invoice/pdf-render', () => ({
  htmlToPdfBlob: spies.htmlToPdfBlob,
  downloadBlob: spies.downloadBlob,
}))
vi.mock('#/lib/analytics/track', () => ({ track: spies.track }))
vi.mock('#/components/instant-invoice/AuthGateDialog', () => ({
  AuthGateDialog: ({ open }: { open: boolean }) => (open ? <div role="dialog">signup dialog</div> : null),
}))

const { SalaryCertificateTool } = await import('./SalaryCertificateTool')

const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } })
const field = (label: RegExp, scope: HTMLElement = document.body) =>
  within(scope).getByLabelText<HTMLInputElement>(label, { selector: 'input,textarea,select' })
const downloadButton = () => screen.getAllByRole('button', { name: /Download PDF|تنزيل PDF/ })[0]
const lastHtml = () => (spies.htmlToPdfBlob.mock.calls.at(-1) as unknown as string[])[0]

beforeEach(() => {
  localStorage.clear()
  spies.htmlToPdfBlob.mockClear()
  spies.downloadBlob.mockClear()
  spies.track.mockClear()
})

async function fillArabic() {
  renderWithRouter(<SalaryCertificateTool lang="ar" />)
  await screen.findByRole('heading', { name: 'بيانات خطاب التعريف بالراتب' })
  type(field(/^اسم المنشأة/), 'مؤسسة الأفق التجارية')
  type(field(/^اسم الموظف/), 'محمد أحمد')
  type(field(/^رقم الهوية أو الإقامة/), '1012345678')
  type(field(/^الجنسية/), 'سعودي')
  type(field(/^المسمى الوظيفي/), 'محاسب')
  type(field(/^تاريخ الالتحاق بالعمل/), '2022-03-01')
  type(field(/^الراتب الأساسي/), '6000')
  type(field(/^بدل السكن/), '1500')
  type(field(/^بدل النقل/), '500')
}

describe('SalaryCertificateTool', () => {
  it('adds up the salary breakdown as it is typed (Arabic digits and ر.س)', async () => {
    await fillArabic()
    expect(screen.getByTestId('doc-total').textContent).toBe('٨٬٠٠٠٫٠٠ ر.س')
    expect(screen.getByTestId('doc-amount-words').textContent).toContain('فقط ثمانية آلاف ريال سعودي لا غير')
  })

  it('blocks the download and lists the missing fields', async () => {
    renderWithRouter(<SalaryCertificateTool lang="en" />)
    await screen.findByRole('heading', { name: 'Salary certificate details' })
    fireEvent.click(downloadButton())
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(/Enter the company name/)
    expect(alert.textContent).toMatch(/Enter a 10-digit national ID or iqama number/)
    expect(alert.textContent).toMatch(/Enter the basic salary/)
    expect(spies.htmlToPdfBlob).not.toHaveBeenCalled()
  })

  it('downloads an Arabic letter by default, tracks it without personal data and keeps the draft', async () => {
    await fillArabic()
    fireEvent.click(downloadButton())
    await waitFor(() => expect(spies.downloadBlob).toHaveBeenCalledTimes(1))
    const html = lastHtml()
    expect(html).toContain('dir="rtl"')
    expect(html).toContain('خطاب تعريف بالراتب')
    expect(html).toContain('إلى من يهمه الأمر')
    expect(html).toContain('محمد أحمد')
    expect(html).toContain('1012345678')
    expect(html).toContain('8,000.00')
    expect(html).toContain('فقط ثمانية آلاف ريال سعودي لا غير')
    expect(html).toContain('الختم')
    expect(spies.downloadBlob.mock.calls[0][1]).toMatch(/^qaftr-salary-certificate-\d{4}-\d{2}-\d{2}\.pdf$/)
    expect(spies.track).toHaveBeenCalledWith('document_pdf_download', {
      tool: 'salary_certificate',
      output_lang: 'ar',
      currency: 'SAR',
    })
    expect(localStorage.getItem(DOCUMENT_DRAFT_KEYS['salary-certificate'])).toContain('محمد أحمد')
  })

  it('writes the English letter when English is chosen, with a custom addressee', async () => {
    renderWithRouter(<SalaryCertificateTool lang="en" />)
    await screen.findByRole('heading', { name: 'Salary certificate details' })
    type(field(/^Company name/), 'Horizon Trading Est.')
    type(field(/^Addressed to/), 'Al Rajhi Bank')
    type(field(/^Employee name/), 'Mohammed Ahmed')
    type(field(/^National ID or iqama number/), '2456789012')
    type(field(/^Nationality/), 'Indian')
    type(field(/^Job title/), 'Accountant')
    type(field(/^Joining date/), '2022-03-01')
    type(field(/^Basic salary/), '6000')
    expect(screen.getByTestId('doc-total').textContent).toBe('6,000.00 SAR')
    fireEvent.click(downloadButton())
    await waitFor(() => expect(spies.downloadBlob).toHaveBeenCalledTimes(1))
    const html = lastHtml()
    expect(html).toContain('dir="ltr"')
    expect(html).toContain('Salary Certificate')
    expect(html).toContain('Al Rajhi Bank')
    expect(html).not.toContain('To whom it may concern')
    expect(html).toContain('1 Mar 2022')
    expect(html).toContain('Six thousand Saudi riyals only')
    expect(html).toContain('Stamp')
  })
})
