import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { decodeZatcaQrPayload } from '@zatca/shared'
import { SampleInvoice, sampleInvoice } from './SampleInvoice'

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
})
