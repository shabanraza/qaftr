import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sendEmail } from './send'
import { captureServerError } from '#/lib/observability/server'

vi.mock('#/lib/observability/server', () => ({ captureServerError: vi.fn() }))

const content = { subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' }
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

describe('sendEmail', () => {
  beforeEach(() => {
    vi.mocked(captureServerError).mockClear()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  it('posts to Resend from Qaftr with a reply-to and the given headers', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(reply(200, { id: 'm1' }))
    const result = await sendEmail('a@b.com', content, {
      apiKey: 'test-key',
      fetchFn,
      headers: { 'List-Unsubscribe': '<https://qaftr.com/u>' },
    })
    expect(result).toEqual({ sent: true })
    expect(fetchFn).toHaveBeenCalledTimes(1)
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('https://api.resend.com/emails')
    expect(init?.method).toBe('POST')
    expect(init?.headers).toEqual({
      Authorization: 'Bearer test-key',
      'Content-Type': 'application/json',
    })
    expect(JSON.parse(init?.body as string)).toEqual({
      from: 'Qaftr <noreply@qaftr.com>',
      reply_to: 'support@qaftr.com',
      to: 'a@b.com',
      subject: 'Hi',
      html: '<p>Hi</p>',
      text: 'Hi',
      headers: { 'List-Unsubscribe': '<https://qaftr.com/u>' },
    })
  })

  it('skips without an API key', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    await expect(sendEmail('a@b.com', content, { apiKey: '', fetchFn })).resolves.toEqual({ sent: false })
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('reports a refused email as not sent, with the reason', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(reply(429, { name: 'daily_quota_exceeded', message: 'Daily quota reached' }))
    await expect(sendEmail('a@b.com', content, { apiKey: 'test-key', fetchFn })).resolves.toEqual({ sent: false })
    const error = vi.mocked(captureServerError).mock.calls[0][0] as Error
    expect(error.message).toBe('Resend 429 daily_quota_exceeded: Daily quota reached')
  })

  it('handles an error reply that is not JSON', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response('<html>', { status: 502 }))
    await expect(sendEmail('a@b.com', content, { apiKey: 'test-key', fetchFn })).resolves.toEqual({ sent: false })
    expect(captureServerError).toHaveBeenCalledTimes(1)
  })

  it('never throws when the network fails', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockRejectedValue(new Error('network down'))
    await expect(sendEmail('a@b.com', content, { apiKey: 'test-key', fetchFn })).resolves.toEqual({ sent: false, unsure: true })
  })
})
