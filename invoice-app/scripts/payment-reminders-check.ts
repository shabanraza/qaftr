/**
 * Runs payment reminders against a real Postgres (the dev branch) with a made-up
 * email sender: who gets one, who must not, and no second copy. Sends nothing,
 * uses dates in 2031 so other rows are never touched, and deletes its accounts after.
 *   bun scripts/payment-reminders-check.ts
 */
import { inArray } from 'drizzle-orm'

if (process.env.ZATCA_ENV !== 'sandbox' || !process.env.DATABASE_URL) throw new Error('Run this against the development database only')
const { db } = await import('../src/db')
const s = await import('../src/db/schema')
const { claimReminders, findDueReminders, logReminders, releaseReminders, stopClientReminders } = await import('../src/lib/email/payment-reminders-db')
const { runPaymentReminders } = await import('../src/lib/email/payment-reminders')

const tag = `reminder-check-${crypto.randomUUID().slice(0, 8)}`
let failed = 0
const check = (name: string, ok: boolean) => {
  if (!ok) failed++
  console.log(ok ? 'ok  ' : 'FAIL', name)
}
const owners = ['pro', 'free', 'off', 'unverified', 'expired'].map((k) => `${tag}-${k}`)
const [pro, free, off, unverified, expired] = owners as [string, string, string, string, string]
const due = (day: string) => new Date(`${day}T00:00:00Z`)
let seq = 0

try {
  await db.insert(s.user).values(owners.map((id) => ({ id, name: 'Check', email: `${id}@example.com`, emailVerified: id !== unverified })))
  await db.insert(s.businesses).values(owners.map((id) => ({ id, ownerId: id, nameAr: 'فحص', paymentReminders: id !== off })))
  await db.insert(s.entitlements).values([pro, off, unverified, expired].map((ownerId) => ({ ownerId, plan: 'pro' as const, status: ownerId === expired ? ('expired' as const) : ('active' as const) })))
  await db.insert(s.clients).values([
    ...owners.map((id) => ({ id, ownerId: id, name: 'Customer', email: 'customer@example.com' })),
    { id: `${tag}-nomail`, ownerId: pro, name: 'No email', email: null },
    { id: `${tag}-blank`, ownerId: pro, name: 'Blank email', email: ' ' },
    { id: `${tag}-again`, ownerId: pro, name: 'Stopped, saved again', email: ' Stopped@example.com' },
    { id: `${tag}-stopped`, ownerId: pro, name: 'Stopped', email: 'stopped@example.com' },
  ])
  await stopClientReminders(`${tag}-stopped`, new Date())

  const add = async (name: string, over: Partial<typeof s.invoices.$inferInsert> = {}, ownerId = pro) => {
    await db.insert(s.invoices).values({
      id: `${tag}-${name}`, ownerId, businessId: ownerId, clientId: ownerId, seqNumber: ++seq, issueDate: due('2031-05-01'), dueDate: due('2031-05-10'),
      subtotal: '100.00', vatAmount: '15.00', total: '115.00', currency: 'SAR', status: 'unpaid', ...over,
    })
  }
  // Should get one
  await add('today')
  await add('two-days', { dueDate: due('2031-05-08') })
  await add('week', { dueDate: due('2031-05-03'), status: 'overdue' })
  await add('saudi-evening', { dueDate: new Date('2031-05-09T21:30:00Z') }) // already the 10th in Riyadh
  await add('reported', { zatcaStatus: 'reported' })
  // Should not
  await add('tomorrow', { dueDate: due('2031-05-11') })
  await add('three-days', { dueDate: due('2031-05-07') })
  await add('old', { dueDate: due('2031-04-30') })
  await add('no-date', { dueDate: null })
  await add('paid', { status: 'paid' })
  await add('draft', { status: 'draft' })
  for (const zatcaStatus of ['queued', 'rejected', 'draft'] as const) await add(`zatca-${zatcaStatus}`, { zatcaStatus })
  await add('credited')
  await add('credit', { zatcaKind: 'credit-note', billingReferenceInvoiceId: `${tag}-credited` })
  for (const c of ['nomail', 'blank', 'stopped', 'again']) await add(`to-${c}`, { clientId: `${tag}-${c}` })
  for (const [name, id] of Object.entries({ free, off, unverified, expired })) await add(`owner-${name}`, {}, id)

  const found = (await findDueReminders('2031-05-10', 40)).filter((r) => r.invoiceId.startsWith(tag))
  const got = found.map((r) => `${r.invoiceId.slice(tag.length + 1)}:${r.stage}`).sort()
  const want = ['reported:due', 'saudi-evening:due', 'today:due', 'two-days:due', 'week:late']
  check(`only the right invoices: ${got.join(' ')}`, JSON.stringify(got) === JSON.stringify(want))
  const one = found.find((r) => r.invoiceId.endsWith('-saudi-evening'))
  check('the due day is the Saudi day, and the amount is text', one?.dueDay === '2031-05-10' && one.total === '115.00' && typeof one.seqNumber === 'number')
  check('the limit holds', (await findDueReminders('2031-05-10', 2)).length === 2)

  await add('other-owner', {}, free)
  await db.insert(s.entitlements).values({ ownerId: free, plan: 'pro', status: 'active' })
  const shared = await findDueReminders('2031-05-10', 2)
  check('a second business gets its turn before the first one\'s second', new Set(shared.map((r) => r.ownerId)).size === 2)
  await db.delete(s.entitlements).where(inArray(s.entitlements.ownerId, [free]))

  let emails = 0
  const run = (sent: boolean) =>
    runPaymentReminders({
      findDue: findDueReminders, claim: claimReminders, release: releaseReminders, log: logReminders,
      send: async () => (sent && emails++, sent ? { sent } : { sent, error: 'down' }) as never,
      siteUrl: 'https://example.com', secret: 'check', now: new Date('2031-05-10T06:00:00Z'),
    })
  await run(false)
  check('a failed send can be tried again', (await findDueReminders('2031-05-10', 40)).length === want.length)
  await Promise.all([run(true), run(true)])
  check(`two runs at once send each one once (${emails})`, emails === want.length)
  await run(true)
  check('a later run sends nothing more', emails === want.length)
  const events = await db.select().from(s.invoiceEvents).where(inArray(s.invoiceEvents.ownerId, owners))
  check('each is in the invoice history', events.length === want.length && events.every((e) => e.type === 'reminder_sent' && e.channel === 'email'))
  check('the late one still follows a week after the first', (await findDueReminders('2031-05-17', 40)).some((r) => r.invoiceId === `${tag}-today` && r.stage === 'late'))
} finally {
  await db.delete(s.invoices).where(inArray(s.invoices.ownerId, owners))
  await db.delete(s.user).where(inArray(s.user.id, owners))
}
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
