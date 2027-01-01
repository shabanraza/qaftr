import { describe, expect, it, vi } from 'vitest'
import { handleUnsubscribe } from './unsubscribe-handler'
import { stopRemindersUrl, unsubscribeUrl } from './unsubscribe'

const secret = 'test-secret-0123456789'
const now = new Date('2026-12-20T06:00:00Z')

async function link(userId = 'u1') {
  return unsubscribeUrl('https://qaftr.com', userId, secret)
}

function deps() {
  return { secret, now, markUnsubscribed: vi.fn().mockResolvedValue(true), stopClientReminders: vi.fn(async () => {}) }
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

describe('a customer stopping payment reminders', () => {
  const call = async (method: string, edit = (u: string) => u) => {
    const stopClientReminders = vi.fn(async () => {})
    const markUnsubscribed = vi.fn(async () => true)
    const url = edit(await stopRemindersUrl('https://qaftr.com', 'c1', 'secret'))
    const res = await handleUnsubscribe(new Request(url, { method }), { secret: 'secret', now: new Date(), markUnsubscribed, stopClientReminders })
    return { res, stopClientReminders, markUnsubscribed }
  }

  it('asks on GET and stops on POST, for that customer only', async () => {
    const get = await call('GET')
    expect(get.stopClientReminders).not.toHaveBeenCalled()
    expect(await get.res.text()).toContain('?c=c1&amp;s=')
    const post = await call('POST')
    expect(post.res.status).toBe(200)
    expect(post.stopClientReminders).toHaveBeenCalledWith('c1', expect.any(Date))
    expect(post.markUnsubscribed).not.toHaveBeenCalled()
  })

  it('refuses the same signature used for a user account', async () => {
    const { res, markUnsubscribed } = await call('POST', (u) => u.replace('c=c1', 'u=c1'))
    expect(res.status).toBe(400)
    expect(markUnsubscribed).not.toHaveBeenCalled()
  })
})
