import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { getHomeContent } from '#/lib/marketing/home-content'
import { FeatureMap } from './FeatureMap'
import { sketchLine } from './sketch-line'

describe.each(['en', 'ar'] as const)('feature map (%s)', (lang) => {
  it('gives every note one thing in the dashboard to point at', () => {
    const { container } = render(<FeatureMap lang={lang} />)
    const notes = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(notes).toHaveLength(getHomeContent(lang).features.list.length)
    for (const note of notes) {
      const id = note.getAttribute('data-note')
      expect(container.querySelectorAll(`[data-point="${id}"]`), `${id}`).toHaveLength(1)
    }
  })

  it('shows the WhatsApp icon, with the word only for screen readers', () => {
    const { container } = render(<FeatureMap lang={lang} />)
    expect(container.querySelector('[data-note=reminders] h3')?.textContent).toMatch(/WhatsApp|واتساب/)
    container.querySelectorAll('.sr-only').forEach((el) => el.remove())
    expect(container.textContent).not.toMatch(/WhatsApp|واتساب/)
    expect(container.querySelectorAll('[data-icon=whatsapp]').length).toBeGreaterThanOrEqual(4)
  })
})

describe('sketchLine', () => {
  it('starts at the note, ends at the target, and is the same on every draw', () => {
    const line = sketchLine({ x: 0, y: 10 }, { x: 80, y: 60 }, 0.3)
    expect(line.path).toMatch(/^M0 10 /)
    expect(line.path).toMatch(/ 80 60$/)
    expect(line.head).toContain('80 60')
    expect(sketchLine({ x: 0, y: 10 }, { x: 80, y: 60 }, 0.3)).toEqual(line)
  })
})
