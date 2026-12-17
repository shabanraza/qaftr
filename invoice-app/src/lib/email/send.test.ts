import { describe, expect, it, vi } from 'vitest'

vi.mock('#/lib/observability/server', () => ({ captureServerError: vi.fn() }))
vi.mock('./binding', () => ({ envEmailBinding: vi.fn().mockResolvedValue(null) }))

import { sendEmail } from './send'

const content = { subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' }

describe('sendEmail', () => {
  it('sends from Qaftr with a reply-to and the given headers', async () => {
    const send = vi.fn().mockResolvedValue({ messageId: 'm1' })
    const result = await sendEmail('a@b.com', content, {
      binding: { send },
      headers: { 'List-Unsubscribe': '<https://qaftr.com/u>' },
    })
    expect(result).toEqual({ sent: true })
    expect(send).toHaveBeenCalledWith({
      from: { email: 'noreply@qaftr.com', name: 'Qaftr' },
      replyTo: 'support@qaftr.com',
      to: 'a@b.com',
      subject: 'Hi',
      html: '<p>Hi</p>',
      text: 'Hi',
      headers: { 'List-Unsubscribe': '<https://qaftr.com/u>' },
    })
  })

  it('skips without a binding', async () => {
    await expect(sendEmail('a@b.com', content, { binding: null })).resolves.toEqual({ sent: false })
  })

  it('never throws when the binding fails', async () => {
    const err = Object.assign(new Error('domain not onboarded'), { code: 'E_SENDER_DOMAIN_NOT_AVAILABLE' })
    const send = vi.fn().mockRejectedValue(err)
    await expect(sendEmail('a@b.com', content, { binding: { send } })).resolves.toEqual({ sent: false })
  })
})
