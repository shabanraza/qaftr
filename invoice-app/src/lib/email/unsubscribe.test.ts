import { describe, expect, it } from 'vitest'
import { signUnsubscribe, unsubscribeUrl, verifyUnsubscribe } from './unsubscribe'

const secret = 'test-secret-0123456789'

describe('unsubscribe links', () => {
  it('verifies its own signature', async () => {
    const sig = await signUnsubscribe('user-1', secret)
    expect(sig).toMatch(/^[A-Za-z0-9_-]+$/)
    await expect(verifyUnsubscribe('user-1', sig, secret)).resolves.toBe(true)
  })

  it("rejects another user's signature", async () => {
    const sig = await signUnsubscribe('user-1', secret)
    await expect(verifyUnsubscribe('user-2', sig, secret)).resolves.toBe(false)
  })

  it('rejects a tampered or empty signature', async () => {
    const sig = await signUnsubscribe('user-1', secret)
    const tampered = (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1)
    await expect(verifyUnsubscribe('user-1', tampered, secret)).resolves.toBe(false)
    await expect(verifyUnsubscribe('user-1', '', secret)).resolves.toBe(false)
  })

  it('rejects a signature made with another secret', async () => {
    const sig = await signUnsubscribe('user-1', 'other-secret')
    await expect(verifyUnsubscribe('user-1', sig, secret)).resolves.toBe(false)
  })

  it('builds the link with the user id and signature', async () => {
    const url = await unsubscribeUrl('https://qaftr.com', 'user 1', secret)
    const parsed = new URL(url)
    expect(parsed.origin + parsed.pathname).toBe('https://qaftr.com/api/email/unsubscribe')
    expect(parsed.searchParams.get('u')).toBe('user 1')
    await expect(verifyUnsubscribe('user 1', parsed.searchParams.get('s')!, secret)).resolves.toBe(true)
  })
})
