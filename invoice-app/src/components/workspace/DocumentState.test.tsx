import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { DocumentState, retryUnlessNotFound } from './DocumentState'

const notFound = { data: { code: 'NOT_FOUND' } }
const back = <a href="/back">Back to list</a>

describe('DocumentState', () => {
  it('shows a skeleton while loading', () => {
    render(<DocumentState lang="en" kind="invoice" isPending error={null} onRetry={vi.fn()} back={back} />)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([
    ['the server says not found', notFound],
    ['nothing comes back', null],
  ])('says the document does not exist when %s', (_, error) => {
    render(<DocumentState lang="en" kind="invoice" isPending={false} error={error} onRetry={vi.fn()} back={back} />)
    expect(screen.getByRole('alert').textContent).toContain("This invoice doesn't exist.")
    expect(screen.getByRole('link', { name: 'Back to list' })).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('names a quote, in Arabic too', () => {
    render(<DocumentState lang="ar" kind="quote" isPending={false} error={notFound} onRetry={vi.fn()} back={back} />)
    expect(screen.getByRole('alert').textContent).toContain('عرض السعر هذا غير موجود.')
  })

  it('offers a retry for any other failure', () => {
    const onRetry = vi.fn()
    render(<DocumentState lang="en" kind="quote" isPending={false} error={new Error('INTERNAL_ERROR')} onRetry={onRetry} back={back} />)
    expect(screen.queryByRole('link')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('does not retry a not-found answer', () => {
    expect(retryUnlessNotFound(0, notFound)).toBe(false)
    expect(retryUnlessNotFound(0, new Error('x'))).toBe(true)
    expect(retryUnlessNotFound(3, new Error('x'))).toBe(false)
  })
})
