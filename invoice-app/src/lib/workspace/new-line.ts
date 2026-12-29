import type { EditorLine } from './invoice-editor'

let lineCounter = 0

/** An empty item row. */
export function newLine(): EditorLine {
  lineCounter += 1
  return { id: `line-${lineCounter}-${Date.now()}`, description: '', qty: '1', unitPrice: '' }
}
