import { describe, expect, it, vi } from 'vitest'
import { NUDGE_BATCH_LIMIT, runNudge, shouldRunNudge } from './nudge'
import { verifyUnsubscribe } from './unsubscribe'

const now = new Date('2026-12-20T06:00:00Z')
const secret = 'test-secret-0123456789'

function deps(overrides: Partial<Parameters<typeof runNudge>[0]> = {}) {
  return {
    findCandidates: vi.fn().mockResolvedValue([
      { userId: 'u1', email: 'a@example.com', name: 'A' },
      { userId: 'u2', email: 'b@example.com', name: 'B' },
    ]),
    markSent: vi.fn().mockResolvedValue(undefined),
    send: vi.fn().mockResolvedValue({ sent: true }),
    siteUrl: 'https://qaftr.com',
    secret,
    now,
    ...overrides,
  }
}

describe('shouldRunNudge', () => {
  it('runs only in the 06:00 UTC hour', () => {
    expect(shouldRunNudge(new Date('2026-12-20T06:00:00Z'))).toBe(true)
    expect(shouldRunNudge(new Date('2026-12-20T06:59:00Z'))).toBe(true)
    expect(shouldRunNudge(new Date('2026-12-20T05:00:00Z'))).toBe(false)
    expect(shouldRunNudge(new Date('2026-12-20T07:00:00Z'))).toBe(false)
  })
})

describe('runNudge', () => {
  it('asks for users whose only invoice is at least 7 days old, 50 at a time', async () => {
    const d = deps()
    await runNudge(d)
    expect(NUDGE_BATCH_LIMIT).toBe(50)
    expect(d.findCandidates).toHaveBeenCalledWith(new Date('2026-12-13T06:00:00Z'), 50)
  })

  it('sends with one-click unsubscribe headers and marks sent users', async () => {
    const send = vi.fn().mockResolvedValue({ sent: true })
    const d = deps({ send })
    const summary = await runNudge(d)
    expect(summary).toEqual({ sent: 2, failed: 0 })
    expect(d.markSent).toHaveBeenCalledWith('u1', now)
    expect(d.markSent).toHaveBeenCalledWith('u2', now)
    const [to, content, opts] = send.mock.calls[0]
    expect(to).toBe('a@example.com')
    expect(content.text).toContain('/workspace/new-invoice')
    expect(opts.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    const link = opts.headers['List-Unsubscribe'].replace(/^<|>$/g, '')
    expect(content.text).toContain(link)
    const url = new URL(link)
    expect(url.searchParams.get('u')).toBe('u1')
    await expect(verifyUnsubscribe('u1', url.searchParams.get('s')!, secret)).resolves.toBe(true)
  })

  it('keeps going when one user throws', async () => {
    const d = deps({
      markSent: vi.fn().mockRejectedValueOnce(new Error('db blip')).mockResolvedValueOnce(undefined),
    })
    const summary = await runNudge(d)
    expect(summary).toEqual({ sent: 1, failed: 1 })
    expect(d.send).toHaveBeenCalledTimes(2)
  })

  it('does not mark a user whose send was skipped or failed', async () => {
    const d = deps({
      send: vi
        .fn()
        .mockResolvedValueOnce({ sent: false })
        .mockResolvedValueOnce({ sent: true }),
    })
    const summary = await runNudge(d)
    expect(summary).toEqual({ sent: 1, failed: 1 })
    expect(d.markSent).toHaveBeenCalledTimes(1)
    expect(d.markSent).toHaveBeenCalledWith('u2', now)
  })
})
