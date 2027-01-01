import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ToolFaqSection } from './ToolFaqSection'

const ITEMS = [
  { question: 'First?', answer: 'First answer.' },
  { question: 'Second?', answer: 'Second answer.', link: { label: 'Read more', href: '/guides' } },
]

describe('shared FAQ', () => {
  afterEach(cleanup)

  it('is one centred column of closed accordion rows', () => {
    const { container } = render(<ToolFaqSection title="Questions" items={ITEMS} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Questions' }).className).toContain('text-center')
    const rows = container.querySelectorAll('details')
    expect(rows).toHaveLength(ITEMS.length)
    rows.forEach((row) => expect(row.hasAttribute('open')).toBe(false))
    expect(container.querySelector('[data-faq]')?.className).toContain('max-w-3xl')
    expect(container.innerHTML).not.toMatch(/grid-cols-2|columns-2/)
  })

  it('keeps every answer and its link in the HTML while closed', () => {
    const { container } = render(<ToolFaqSection title="Questions" items={ITEMS} />)
    expect(container.textContent).toContain('First answer.')
    expect(container.textContent).toContain('Second answer.')
    expect(container.querySelector('a[href="/guides"]')?.textContent).toBe('Read more')
  })
})

/** Every page with an FAQ uses the shared part, so none can drift back. */
describe('FAQ pages', () => {
  it.each([
    'routes/index.tsx',
    'routes/support.tsx',
    'components/marketing/SeoLandingPage.tsx',
    'components/marketing/GuideArticle.tsx',
    'components/tools/SaWaveGuide.tsx',
    'components/tools/ToolPage.tsx',
    'components/ae/AeGuideContent.tsx',
  ])('%s renders the shared FAQ', (file) => {
    const source = readFileSync(resolve(process.cwd(), 'src', file), 'utf-8')
    expect(source).toContain('<ToolFaqSection')
    expect(source).not.toMatch(/<details|<Accordion/)
  })
})
