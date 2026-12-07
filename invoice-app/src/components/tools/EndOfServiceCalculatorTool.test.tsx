import { describe, expect, it } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithRouter } from '#/test/render-with-router'
import { EndOfServiceCalculatorTool } from './EndOfServiceCalculatorTool'

const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { selector: 'input,select' }), { target: { value } })

async function setup(lang: 'ar' | 'en') {
  renderWithRouter(<EndOfServiceCalculatorTool lang={lang} />)
  await screen.findByTestId('eos-empty')
}

describe('EndOfServiceCalculatorTool', () => {
  it('asks for the wage and service period before showing a result', async () => {
    await setup('en')
    expect(screen.getByTestId('eos-empty').textContent).toMatch(/Enter the wage and the service period/)
    expect(screen.queryByTestId('eos-payable')).toBeNull()
  })

  it('calculates the full award from start and end dates (article 84)', async () => {
    await setup('en')
    type(/^Last monthly wage/, '10000')
    type(/^Start date/, '2020-01-01')
    type(/^Last working day/, '2024-12-31')
    expect(screen.getByTestId('eos-period').textContent).toBe('5 years')
    expect(screen.getByTestId('eos-full').textContent).toBe('25,000.00 SAR')
    expect(screen.getByTestId('eos-payable').textContent).toBe('25,000.00 SAR')
  })

  it('pays one third on resignation after five years and says why', async () => {
    await setup('en')
    type(/^Last monthly wage/, '10000')
    type(/^Start date/, '2020-01-01')
    type(/^Last working day/, '2024-12-31')
    type(/^Reason for ending/, 'resignation')
    expect(screen.getByTestId('eos-payable').textContent).toBe('8,333.33 SAR')
    expect(screen.getByTestId('eos-note').textContent).toMatch(/one third/i)
    expect(screen.getByTestId('eos-note').textContent).toMatch(/Article 85/)
  })

  it('shows zero for a resignation before two years', async () => {
    await setup('en')
    type(/^Last monthly wage/, '6000')
    type(/^Start date/, '2025-01-01')
    type(/^Last working day/, '2026-06-30')
    type(/^Reason for ending/, 'resignation')
    expect(screen.getByTestId('eos-period').textContent).toBe('1 year, 6 months')
    expect(screen.getByTestId('eos-payable').textContent).toBe('0.00 SAR')
  })

  it('flags an end date before the start date', async () => {
    await setup('en')
    type(/^Last monthly wage/, '6000')
    type(/^Start date/, '2025-01-01')
    type(/^Last working day/, '2024-06-30')
    expect(screen.getByTestId('eos-empty').textContent).toMatch(/on or after the start date/)
  })

  it('accepts the service period as years, months and days, in Arabic', async () => {
    await setup('ar')
    type(/^آخر أجر شهري/, '١٠٬٠٠٠')
    fireEvent.click(screen.getByText('بالسنوات والأشهر'))
    type(/^السنوات/, '8')
    expect(screen.getByTestId('eos-period').textContent).toBe('٨ سنوات')
    expect(screen.getByTestId('eos-payable').textContent).toBe('٥٥٬٠٠٠٫٠٠ ر.س')
    type(/^الأشهر/, '6')
    expect(screen.getByTestId('eos-period').textContent).toBe('٨ سنوات و٦ أشهر')
    expect(screen.getByTestId('eos-payable').textContent).toBe('٦٠٬٠٠٠٫٠٠ ر.س')
  })

  it('carries the estimate disclaimer and a link into Qaftr', async () => {
    await setup('ar')
    const text = document.body.textContent
    expect(text).toMatch(/حساب تقديري/)
    expect(text).toMatch(/غير تابعة لوزارة الموارد البشرية/)
    expect(text).not.toMatch(/[0-9]/)
    expect(screen.getByRole('link', { name: /أصدر فاتورة ضريبية مجاناً/ }).getAttribute('href')).toBe('/tools/fatora#invoice-tool')
  })
})
