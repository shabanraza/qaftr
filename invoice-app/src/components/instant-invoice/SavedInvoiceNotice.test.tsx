import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search }: { children: React.ReactNode; to: string; search?: Record<string, string> }) => (
    <a href={search?.lang ? `${to}?lang=${search.lang}` : to}>{children}</a>
  ),
}))

import { SavedInvoiceNotice } from './SavedInvoiceNotice'

describe('SavedInvoiceNotice', () => {
  it('confirms the save and links to the next invoice and the workspace', () => {
    render(<SavedInvoiceNotice lang="en" />)
    expect(screen.getByText('Invoice saved. Your business details are kept, so the next one is quicker.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Create next invoice' }).getAttribute('href')).toBe('/workspace/new-invoice?lang=en')
    expect(screen.getByRole('link', { name: 'Open workspace' }).getAttribute('href')).toBe('/workspace?lang=en')
  })

  it('warns when the saved number differs from the PDF already downloaded', () => {
    render(<SavedInvoiceNotice lang="en" number={11} pdfNumber={1} />)
    expect(screen.getByText(/Your account already uses INV-001, so this invoice is saved as INV-011/)).toBeTruthy()
  })

  it('renders in Arabic without a lang param', () => {
    render(<SavedInvoiceNotice lang="ar" />)
    expect(screen.getByText('تم حفظ الفاتورة. بياناتك التجارية محفوظة، فالفاتورة القادمة أسرع.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'إنشاء الفاتورة التالية' }).getAttribute('href')).toBe('/workspace/new-invoice')
  })
})
