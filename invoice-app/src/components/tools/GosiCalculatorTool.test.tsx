import { describe, expect, it } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithRouter } from '#/test/render-with-router'
import { GosiCalculatorTool } from './GosiCalculatorTool'

const TODAY = '2026-12-07'
const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { selector: 'input' }), { target: { value } })
const amount = (id: string) => screen.getByTestId(id).textContent

async function setup(lang: 'ar' | 'en') {
  renderWithRouter(<GosiCalculatorTool lang={lang} today={TODAY} />)
  await screen.findByTestId('gosi-empty')
}

async function fillEnglish() {
  await setup('en')
  type(/^Basic salary/, '8000')
  type(/^Housing allowance/, '2000')
  type(/^Other allowances/, '1000')
}

describe('GosiCalculatorTool', () => {
  it('asks for the basic salary first', async () => {
    await setup('en')
    expect(amount('gosi-empty')).toMatch(/Enter the basic salary/)
  })

  it('calculates a Saudi employee registered before 3 July 2024 at 9% + 0.75%', async () => {
    await fillEnglish()
    expect(amount('gosi-wage')).toBe('10,000.00 SAR')
    expect(amount('gosi-employee-total')).toBe('975.00 SAR')
    expect(amount('gosi-employer-total')).toBe('1,175.00 SAR')
    expect(amount('gosi-net')).toBe('10,025.00 SAR')
    const text = document.body.textContent
    expect(text).toContain('9%')
    expect(text).toContain('0.75%')
    expect(text).toContain('2%')
  })

  it('uses the stepped pension rate for a new entrant', async () => {
    await fillEnglish()
    fireEvent.click(screen.getByText('On or after 3 July 2024'))
    expect(amount('gosi-employee-total')).toBe('1,075.00 SAR')
    expect(amount('gosi-employer-total')).toBe('1,275.00 SAR')
    expect(amount('gosi-net')).toBe('9,925.00 SAR')
    expect(document.body.textContent).toContain('10%')
  })

  it('deducts nothing from a non-Saudi and hides the registration question', async () => {
    await fillEnglish()
    fireEvent.click(screen.getByText('Non-Saudi'))
    expect(amount('gosi-employee-total')).toBe('0.00 SAR')
    expect(amount('gosi-employer-total')).toBe('200.00 SAR')
    expect(amount('gosi-net')).toBe('11,000.00 SAR')
    expect(screen.queryByText('On or after 3 July 2024')).toBeNull()
    expect(document.body.textContent).toMatch(/occupational hazards only/i)
  })

  it('says when the 45,000 cap was applied', async () => {
    await setup('en')
    type(/^Basic salary/, '50000')
    expect(amount('gosi-wage')).toBe('45,000.00 SAR')
    expect(screen.getByTestId('gosi-capped').textContent).toMatch(/45,000/)
  })

  it('shows Arabic digits, ر.س and the disclaimer in Arabic', async () => {
    await setup('ar')
    type(/^الراتب الأساسي/, '٨٠٠٠')
    type(/^بدل السكن/, '2000')
    expect(amount('gosi-employee-total')).toBe('٩٧٥٫٠٠ ر.س')
    const text = document.body.textContent
    expect(text).toContain('٠٫٧٥٪')
    expect(text).toContain('٩٪')
    expect(text).toMatch(/حساب تقديري/)
    expect(text).toMatch(/غير تابعة للمؤسسة العامة للتأمينات الاجتماعية/)
    expect(text).not.toMatch(/[0-9]/)
  })
})
