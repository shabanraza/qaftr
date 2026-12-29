import type { EditorLine } from './invoice-editor'

const KEY = 'qaftr:workspace-invoice-draft'

export type EditorDraft = {
  businessId: string
  clientId: string
  lines: EditorLine[]
  notes: string
  dueDate: string
  poNumber?: string
  supplyDate: string
}

/** Unsaved invoice for this tab, so leaving to add a customer or upgrade loses nothing. */
export function loadEditorDraft(businessId: string | undefined): EditorDraft | null {
  if (typeof window === 'undefined' || !businessId) return null
  try {
    const draft = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as EditorDraft | null
    return draft?.businessId === businessId && Array.isArray(draft.lines) && draft.lines.length ? draft : null
  } catch {
    return null
  }
}

export function saveEditorDraft(draft: EditorDraft): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(draft))
  } catch {
    // Storage full or blocked: the editor still works, it just won't survive leaving.
  }
}

export function clearEditorDraft(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Nothing stored.
  }
}
