import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('html2canvas', () => ({ default: vi.fn() }))
vi.mock('jspdf', () => {
  // What a browser says when a deploy has replaced the file.
  throw new TypeError('Importing a module script failed.')
})

const { htmlToPdfBlob } = await import('./pdf-render')

describe('htmlToPdfBlob', () => {
  afterEach(() => document.querySelectorAll('iframe').forEach((el) => el.remove()))

  it('says the page needs a refresh when the PDF code cannot be loaded', async () => {
    await expect(htmlToPdfBlob('<p>Invoice</p>')).rejects.toThrow('PDF_LOAD_FAILED')
    expect(document.querySelector('iframe')).toBeNull()
  })
})
