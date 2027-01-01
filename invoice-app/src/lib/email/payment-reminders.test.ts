import { describe, expect, it, vi } from 'vitest'
import { REMINDER_BATCH_LIMIT, runPaymentReminders, shouldRunPaymentReminders } from './payment-reminders'
import type { ReminderCandidate, ReminderKey } from './payment-reminders'
import { paymentReminderEmail, senderName } from './templates'

const invoice: ReminderCandidate = {
  invoiceId: 'i1', ownerId: 'u1', clientId: 'c1', stage: 'due', seqNumber: 12, total: '1150.00', currency: 'SAR', dueDay: '2027-01-10',
  businessAr: 'مؤسسة المثال', businessEn: 'Example Est', bankName: 'Example Bank', iban: 'SA0380000000608010167519',
  clientName: 'Acme', clientEmail: 'acme@example.com', ownerEmail: 'owner@example.com',
}
const run = (over: Partial<Parameters<typeof runPaymentReminders>[0]> = {}) => {
  const deps = {
    findDue: vi.fn(async () => [invoice]),
    claim: vi.fn(async (r: ReminderKey[]) => r),
    release: vi.fn(async () => {}),
    log: vi.fn(async () => {}),
    send: vi.fn(async () => ({ sent: true })),
    siteUrl: 'https://qaftr.com', secret: 's', now: new Date('2027-01-10T06:00:00Z'),
    ...over,
  }
  return { deps, result: runPaymentReminders(deps as never) }
}

describe('payment reminders', () => {
  it('asks for invoices of the Saudi day and emails the customer, with replies going to the owner', async () => {
    const send = vi.fn(async () => ({ sent: true }))
    const { deps, result } = run({ now: new Date('2027-01-10T22:00:00Z'), send })
    expect(await result).toEqual({ sent: 1, failed: 0 })
    expect(deps.findDue).toHaveBeenCalledWith('2027-01-11', REMINDER_BATCH_LIMIT)
    const [to, content, opts] = send.mock.calls[0] as unknown as [string, { subject: string; text: string }, { replyTo: string; fromName: string; headers: Record<string, string> }]
    expect(to).toBe('acme@example.com')
    expect(opts.replyTo).toBe('owner@example.com')
    expect(opts.fromName).toContain('مؤسسة المثال')
    expect(opts.headers['List-Unsubscribe']).toContain('/api/email/unsubscribe?c=c1&s=')
    expect(content.text).toContain('INV-012')
    expect(content.text).toContain('SA0380000000608010167519')
    expect(deps.log).toHaveBeenCalledWith([invoice])
  })

  it('claims before sending, and skips one another run has taken', async () => {
    const order: string[] = []
    await run({ claim: async (r) => (order.push('claim'), r), send: async () => (order.push('send'), { sent: true }) }).result
    expect(order).toEqual(['claim', 'send'])
    const { deps, result } = run({ claim: vi.fn(async () => []) })
    expect(await result).toEqual({ sent: 0, failed: 0 })
    expect(deps.send).not.toHaveBeenCalled()
  })

  it('gives the place back when the email was not sent, and goes on with the others', async () => {
    const send = vi.fn().mockResolvedValueOnce({ sent: false }).mockResolvedValue({ sent: true })
    const { deps, result } = run({ findDue: async () => [invoice, { ...invoice, invoiceId: 'i2' }], send })
    expect(await result).toEqual({ sent: 1, failed: 1 })
    expect(deps.release).toHaveBeenCalledTimes(1)
    expect(deps.release).toHaveBeenCalledWith([invoice])
  })

  it('keeps the place when no answer came, because the email may be out', async () => {
    const { deps, result } = run({ send: vi.fn(async () => ({ sent: false, unsure: true as const })) })
    expect(await result).toEqual({ sent: 0, failed: 1 })
    expect(deps.release).not.toHaveBeenCalled()
  })

  it('stays within the 50 requests a free Worker may make', async () => {
    const calls = { n: 0 }
    const count = <T,>(v: T) => (calls.n++, v)
    const many = Array.from({ length: REMINDER_BATCH_LIMIT }, (_, i) => ({ ...invoice, invoiceId: `i${i}` }))
    const wait = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((done: () => void) => void done()) as never)
    const { result } = run({ findDue: async () => count(many), claim: async (r) => count(r), log: async () => count(undefined), send: async () => count({ sent: true }) })
    expect((await result).sent).toBe(REMINDER_BATCH_LIMIT)
    wait.mockRestore()
    expect(calls.n).toBeLessThan(50)
  })

  it('runs once a day, at 10:00 in Riyadh', () => {
    const hours = Array.from({ length: 24 }, (_, h) => h).filter((h) => shouldRunPaymentReminders(new Date(Date.UTC(2027, 0, 1, h))))
    expect(hours).toEqual([7])
  })

  it('keeps the place when only the history could not be written: the email is out', async () => {
    const { deps, result } = run({ log: async () => { throw new Error('db') } })
    expect(await result).toEqual({ sent: 1, failed: 0 })
    expect(deps.release).not.toHaveBeenCalled()
  })
})

describe('the reminder email', () => {
  const email = (over = {}) => paymentReminderEmail({ ...invoice, stopUrl: 'https://qaftr.com/stop', ...over })
  it('says due or late, in both languages', () => {
    expect(email().text).toMatch(/is due/)
    expect(email({ stage: 'late' }).text).toMatch(/was due/)
    expect(email().text).toContain('1,150.00')
    expect(email().text).toContain('مستحقة')
  })
  it('leaves the bank line out without an IBAN, and escapes names', () => {
    expect(email().text).toContain('Example Bank، الآيبان')
    expect(email({ iban: null }).text).not.toMatch(/IBAN/)
    expect(email({ clientName: '<b>x</b>' }).html).not.toContain('<b>x</b>')
  })
  it('cannot be used to forge the sender', () => {
    expect(senderName('A" <evil@example.com>\r\nBcc: x')).not.toMatch(/["<>@\r\n]/)
  })
})
