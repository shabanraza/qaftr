import { describe, expect, it } from 'vitest'
import { planPages } from './pdf-pages'

describe('planPages', () => {
  it('keeps a short invoice on one page', () => {
    expect(planPages({ height: 900, pageHeight: 1000, breaks: [500, 900], table: null })).toEqual([{ start: 0, end: 900, repeatHead: false }])
  })
  it('breaks between rows, never through one, and repeats the table head', () => {
    const pages = planPages({ height: 1500, pageHeight: 1000, breaks: [300, 600, 950, 1100, 1400, 1500], table: { headTop: 200, headBottom: 240, bottom: 1400 } })
    expect(pages).toEqual([
      { start: 0, end: 950, repeatHead: false },
      { start: 950, end: 1500, repeatHead: true },
    ])
  })
  it('leaves room for the repeated head', () => {
    const pages = planPages({ height: 1980, pageHeight: 1000, breaks: [980, 1600, 1980], table: { headTop: 0, headBottom: 50, bottom: 1980 } })
    expect(pages.map((p) => p.end)).toEqual([980, 1600, 1980])
    for (const p of pages) expect(p.end - p.start + (p.repeatHead ? 50 : 0)).toBeLessThanOrEqual(1000)
  })
  it('adds no empty page when only the bottom margin runs over', () => {
    const pages = planPages({ height: 1180, pageHeight: 1158, breaks: [900, 1148], table: null })
    expect(pages).toEqual([{ start: 0, end: 1148, repeatHead: false }])
  })
  it('still moves on when one block is taller than a page', () => {
    const pages = planPages({ height: 2500, pageHeight: 1000, breaks: [2500], table: null })
    expect(pages.map((p) => [p.start, p.end])).toEqual([[0, 1000], [1000, 2000], [2000, 2500]])
  })
})
