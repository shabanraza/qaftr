import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DeleteDocumentButton } from './DeleteDocumentButton'

describe('DeleteDocumentButton', () => {
  it('asks before deleting and names the document', async () => {
    const onDelete = vi.fn(async () => {})
    render(<DeleteDocumentButton lang="en" name="INV-002" onDelete={onDelete} />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete INV-002' }))
    expect(onDelete).not.toHaveBeenCalled()
    expect((await screen.findByRole('dialog')).textContent).toContain('Delete INV-002?')
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('keeps the document on Cancel', async () => {
    const onDelete = vi.fn(async () => {})
    render(<DeleteDocumentButton lang="en" name="INV-002" onDelete={onDelete} />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete INV-002' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(onDelete).not.toHaveBeenCalled()
  })

  it('says so when deleting fails', async () => {
    render(<DeleteDocumentButton lang="en" name="INV-002" onDelete={async () => { throw new Error('x') }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete INV-002' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    expect((await screen.findByRole('alert')).textContent).toBe("Couldn't delete it. Try again.")
  })
})
