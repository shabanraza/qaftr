import { describe, expect, it, vi } from 'vitest'
import { handleUnsubscribe } from './unsubscribe-handler'
import { unsubscribeUrl } from './unsubscribe'

const secret = 'test-secret-0123456789'
const now = new Date('2026-12-20T06:00:00Z')

async function link(userId = 'u1') {
  return unsubscribeUrl('https://qaftr.com', userId, secret)
}

function deps() {
  return { secret, now, markUnsubscribed: vi.fn().mockResolvedValue(true) }
}

describe('handleUnsubscribe', () => {
  it('GET with a valid link shows a confirm form and writes nothing', async () => {
    const d = deps()
    const res = await handleUnsubscribe(new Request(await link()), d)
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain('<form method="post"')
    expect(html).toContain('dir="rtl"')
    expect(d.markUnsubscribed).not.toHaveBeenCalled()
  })

  it('POST (one-click) with a valid link unsubscribes', async () => {
    const d = deps()
    const res = await handleUnsubscribe(
      new Request(await link(), {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: 'List-Unsubscribe=One-Click',
      }),
      d,
    )
    expect(res.status).toBe(200)
    expect(d.markUnsubscribed).toHaveBeenCalledWith('u1', now)
  })

  it('rejects a tampered link with 400 and writes nothing', async () => {
    const d = deps()
    const url = new URL(await link())
    url.searchParams.set('u', 'u2')
    for (const method of ['GET', 'POST']) {
      const res = await handleUnsubscribe(new Request(url, { method }), d)
      expect(res.status).toBe(400)
    }
    expect(d.markUnsubscribed).not.toHaveBeenCalled()
  })

  it('rejects a link with missing params', async () => {
    const res = await handleUnsubscribe(new Request('https://qaftr.com/api/email/unsubscribe'), deps())
    expect(res.status).toBe(400)
  })
})
