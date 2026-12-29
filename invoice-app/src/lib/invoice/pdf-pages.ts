export type PdfPage = { start: number; end: number; repeatHead: boolean }

/**
 * Where a long document splits into pages: only at `breaks` (bottoms of rows
 * and blocks), with the table head repeated on pages that continue the table.
 */
export function planPages(p: {
  height: number
  pageHeight: number
  breaks: number[]
  table: { headTop: number; headBottom: number; bottom: number } | null
}): PdfPage[] {
  const pages: PdfPage[] = []
  // Below the last block there is only empty margin: never a page of its own.
  const height = p.breaks.length ? Math.min(p.height, Math.max(...p.breaks)) : p.height
  let start = 0
  while (start < height) {
    const repeatHead = Boolean(p.table && start >= p.table.headBottom && start < p.table.bottom)
    const room = p.pageHeight - (repeatHead && p.table ? p.table.headBottom - p.table.headTop : 0)
    let end = height
    if (height - start > room) {
      const fits = p.breaks.filter((b) => b > start && b <= start + room)
      // A block taller than a page has to be cut somewhere.
      end = fits.length ? Math.max(...fits) : start + room
    }
    pages.push({ start, end, repeatHead })
    start = end
  }
  return pages
}
