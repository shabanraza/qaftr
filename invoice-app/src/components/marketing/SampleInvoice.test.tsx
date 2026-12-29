import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { decodeZatcaQrPayload } from '@zatca/shared'
import { SampleDashboard } from './SampleDashboard'
import { SampleInvoice, sampleInvoice } from './SampleInvoice'
import { getComparison } from '#/lib/marketing/comparison'

describe('sample invoice on the home page', () => {
  for (const lang of ['ar', 'en'] as const) {
    for (const type of ['standard', 'simplified'] as const) {
      it(`has a valid Phase 1 QR that matches its totals [${lang}, ${type}]`, () => {
        const s = sampleInvoice(lang, type)
        const r = decodeZatcaQrPayload(s.qrPayload)
        expect(r.ok).toBe(true)
        if (!r.ok) return
        expect(r.qr.issues).toEqual([])
        expect(r.qr).toMatchObject({ phase: 1, total: s.totals.total, vatTotal: s.totals.vatAmount })
        expect(Number(s.totals.total)).toBeCloseTo(Number(s.totals.subtotal) * 1.15, 2)
      })
    }
  }

  it('starts as a company tax invoice and switches to a simplified one', () => {
    render(<SampleInvoice lang="en" />)
    const doc = () => screen.getByRole('figure', { name: 'Sample invoice made with Qaftr' })
    expect(within(doc()).getByText('Tax Invoice')).toBeTruthy()
    expect(within(doc()).getByText('فاتورة ضريبية')).toBeTruthy()
    expect(within(doc()).getByText('Example Contracting Co.')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'A consumer' }))
    expect(within(doc()).getByText('Simplified Tax Invoice')).toBeTruthy()
    expect(within(doc()).queryByText('Example Contracting Co.')).toBeNull()
  })

  it('prints Arabic-Indic amounts but Latin document and VAT numbers in Arabic', () => {
    render(<SampleInvoice lang="ar" />)
    const text = screen.getByRole('figure').textContent
    expect(text).toContain('٥٬٢٩٠٫٠٠')
    expect(text).toContain('INV-014')
    expect(text).toContain('300000000000003')
  })

  it('keeps the seller VAT number on a company invoice at phone width', () => {
    render(<SampleInvoice lang="en" />)
    expect(screen.getByText('300000000000003').closest('[class*="hidden"]')).toBeNull()
  })
})

describe('sample dashboard', () => {
  it('says when invoices are due in words, so the example never goes out of date', () => {
    const { container } = render(<SampleDashboard lang="en" />)
    expect(container.textContent).toContain('10 days late')
    expect(container.textContent).toContain('Due in 3 days')
    expect(container.textContent).not.toMatch(/20\d\d/)
  })
})

describe('competitor price range', () => {
  it('quotes entry plans only (69 to about 100), before VAT', () => {
    expect(JSON.stringify(getComparison('en'))).toContain('From about SAR 69–100/month, most before VAT')
    expect(JSON.stringify(getComparison('ar'))).toContain('٦٩–١٠٠')
  })
})
