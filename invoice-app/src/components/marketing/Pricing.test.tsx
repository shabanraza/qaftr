import { describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithRouter } from '#/test/render-with-router'
import { PRO_PRICE_SAR } from '#/lib/billing/copy'
import { FREE_INVOICE_LIMIT } from '#/lib/billing/free-plan'
import { t } from '#/lib/marketing/i18n'
import { toArabicIndic } from '#/lib/sa/format'

vi.mock('#/lib/auth-client', () => ({
  authClient: { useSession: () => ({ data: null }) },
}))

const { Pricing } = await import('./Pricing')

describe.each(['en', 'ar'] as const)('pricing (%s)', (lang) => {
  const n = (v: number) => (lang === 'ar' ? toArabicIndic(String(v)) : String(v))
  const copy = t(lang).home
  const show = async () => {
    cleanup()
    renderWithRouter(<Pricing lang={lang} freeCta={<button>free</button>} onSignUp={() => {}} />)
    await screen.findByRole('heading', { level: 2, name: copy.pricingTitle })
    const card = (name: string) => within(screen.getByRole('article', { name }))
    return { free: card(copy.free.name), pro: card(copy.pro.name) }
  }

  it('is a centred column with the Free plan beside Pro', async () => {
    await show()
    const heading = screen.getByRole('heading', { level: 2 })
    expect(heading.parentElement?.className).toContain('text-center')
    expect(screen.getByRole('heading', { level: 2 }).closest('section')?.id).toBe('pricing')
    expect(screen.getAllByRole('article')).toHaveLength(2)
  })

  it('lists what each plan has, with the limit and prices taken from the code', async () => {
    const { free, pro } = await show()
    expect(copy.free.features[0]).toContain(n(FREE_INVOICE_LIMIT))
    expect(free.getByText(copy.free.features[0])).toBeTruthy()
    expect(free.getAllByRole('listitem').length).toBeGreaterThanOrEqual(6)
    expect(pro.getByText(copy.pro.includes)).toBeTruthy()
    for (const feature of [...copy.pro.features, ...copy.pro.billing]) expect(pro.getByText(feature)).toBeTruthy()
    for (const feature of copy.pro.features) expect(free.queryByText(feature)).toBeNull()
    // Everything in Free is spelled out, except the limit Pro lifts.
    for (const feature of copy.free.features.slice(1)) expect(pro.getByText(feature)).toBeTruthy()
    expect(pro.queryByText(copy.free.features[0])).toBeNull()
  })

  it('switches between monthly and yearly, keeping both prices on the page', async () => {
    const { pro } = await show()
    const price = () => pro.getByTestId('pro-price').textContent
    expect(price()).toBe(n(PRO_PRICE_SAR.monthly))
    expect(pro.getByText(copy.pro.yearly(n(PRO_PRICE_SAR.yearly)))).toBeTruthy()

    fireEvent.click(pro.getByRole('radio', { name: copy.pro.billYearly }))
    expect(price()).toBe(n(PRO_PRICE_SAR.yearly))
    expect(pro.getByText(copy.pro.monthlyAlso(n(PRO_PRICE_SAR.monthly)))).toBeTruthy()
  })

  it('says what a year saves, and how to cancel or get money back right after the button', async () => {
    const { pro } = await show()
    expect(pro.getByText(new RegExp(n(PRO_PRICE_SAR.monthly * 12 - PRO_PRICE_SAR.yearly)))).toBeTruthy()
    const button = pro.getByRole('button')
    expect(button.compareDocumentPosition(pro.getByTestId('pro-terms'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(pro.getByTestId('pro-terms').compareDocumentPosition(pro.getByText(copy.pro.features[0]!))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('makes no invented claim', async () => {
    await show()
    expect(document.body.textContent).not.toMatch(/most popular|VAT included|شامل الضريبة|الأكثر/i)
  })
})
