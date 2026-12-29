// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { DocumentPage } from './DocumentActions'
import { eventsToShow } from '#/lib/workspace/invoice-events'

afterEach(cleanup)

describe('DocumentPage', () => {
  it('keeps the actions in a bar after the document, not above it', () => {
    render(
      <DocumentPage lang="en" actions={<button>Download PDF</button>}>
        <p>Document</p>
      </DocumentPage>,
    )
    const bar = screen.getByRole('group', { name: 'Actions' })
    expect(bar.textContent).toBe('Download PDF')
    expect(bar.className).toContain('sticky bottom-0')
    expect(screen.getByText('Document').compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('eventsToShow', () => {
  const created = { id: '1', type: 'created' }
  it('is empty while the invoice was only created', () => {
    expect(eventsToShow([created])).toEqual([])
    expect(eventsToShow(undefined)).toEqual([])
  })
  it('shows everything once something else has happened', () => {
    const paid = { id: '2', type: 'status_changed' }
    expect(eventsToShow([paid, created])).toEqual([paid, created])
  })
})
