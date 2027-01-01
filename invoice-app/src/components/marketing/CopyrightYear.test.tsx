import { act } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CopyrightYear } from './CopyrightYear'

describe('footer copyright year', () => {
  afterEach(() => vi.useRealTimers())

  it('hydrates without error when the browser clock is in another year than the server', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-01T09:00:00Z'))
    const host = document.createElement('div')
    host.innerHTML = renderToString(<CopyrightYear arabic={false} />)
    expect(host.textContent).toBe('2027')

    vi.setSystemTime(new Date('2026-11-08T09:00:00Z'))
    const onRecoverableError = vi.fn()
    const root = await act(async () => hydrateRoot(host, <CopyrightYear arabic={false} />, { onRecoverableError }))
    expect(onRecoverableError).not.toHaveBeenCalled()
    act(() => root.unmount())
  })

  it('uses Arabic-Indic digits when asked', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-03-01T09:00:00Z'))
    expect(renderToString(<CopyrightYear arabic />)).toContain('٢٠٢٧')
  })
})
