import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { getHomeContent } from '#/lib/marketing/home-content'
import { FeatureMap, measure } from './FeatureMap'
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

describe('measured lines', () => {
  afterEach(() => vi.restoreAllMocks())

  /** Notes on both sides of a 1000px box; `flip` mirrors the page for Arabic. */
  function layOut(flip: boolean) {
    const at = (x: number, y: number, w: number, h: number) => new DOMRect(flip ? 1000 - x - w : x, y, w, h)
    const places: Record<string, DOMRect> = {
      'note:quotes': at(0, 0, 190, 80), 'note:accountant': at(0, 120, 190, 80), 'note:payment': at(0, 240, 190, 80),
      'note:overdue': at(810, 0, 190, 80), 'note:reminders': at(810, 160, 190, 80), 'note:notes': at(500, 400, 280, 60),
      'point:quotes': at(250, 80, 150, 36), 'point:accountant': at(250, 160, 150, 36), 'point:payment': at(250, 200, 150, 36),
      'point:overdue': at(620, 200, 60, 20), 'point:reminders': at(710, 250, 28, 28), 'point:notes': at(420, 320, 60, 20),
    }
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const key = this.dataset.note ? `note:${this.dataset.note}` : this.dataset.point ? `point:${this.dataset.point}` : ''
      return places[key] ?? new DOMRect(0, 0, 1000, 460)
    })
    const { container } = render(<FeatureMap lang={flip ? 'ar' : 'en'} />)
    const box = container.firstElementChild as HTMLElement
    // jsdom does not inherit `direction` from a parent.
    box.style.direction = flip ? 'rtl' : 'ltr'
    const lines = measure(box)
    return Object.fromEntries(lines.map((l) => [l.id, l.path.match(/-?[\d.]+/g)!.slice(-2).map(Number)]))
  }

  it('ends every line on its target, mirrored in Arabic', () => {
    const en = layOut(false)
    vi.restoreAllMocks()
    cleanup()
    const ar = layOut(true)
    expect(Object.keys(en)).toHaveLength(6)
    expect(en.payment).toEqual([255, 218])
    expect(en.reminders).toEqual([743, 264])
    for (const [id, [x, y]] of Object.entries(en)) {
      expect(ar[id][0], id).toBeCloseTo(1000 - x, 0)
      expect(ar[id][1], id).toBe(y)
    }
  })
})
