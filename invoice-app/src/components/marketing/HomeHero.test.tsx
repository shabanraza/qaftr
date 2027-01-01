import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithRouter } from '#/test/render-with-router'
import { t } from '#/lib/marketing/i18n'
import { HomeHero } from './HomeHero'

describe.each(['en', 'ar'] as const)('home hero (%s)', (lang) => {
  it('has one headline and one action, above the free invoice tool', async () => {
    const { container } = renderWithRouter(
      <HomeHero lang={lang} cta="Start">
        <div id="invoice-tool">tool</div>
      </HomeHero>,
    )
    const h1 = await screen.findByRole('heading', { level: 1 })
    expect(h1.textContent).toContain(t(lang).home.titleAccent)

    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(1)
    expect(links[0].getAttribute('href')).toBe(lang === 'en' ? '/?lang=en#invoice-tool' : '/#invoice-tool')
    expect(links[0].getAttribute('data-cta')).toBe('hero_invoice')

    const tool = container.querySelector('#invoice-tool')!
    expect(links[0].compareDocumentPosition(tool) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The three steps are a real sequence, shown under the product.
    for (const step of t(lang).home.steps) expect(screen.getByRole('heading', { name: step.title })).toBeTruthy()
  })
})
