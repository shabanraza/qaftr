/**
 * Drives the ZATCA flow (routers, signing, hourly job) against a real Postgres
 * (the dev branch) with a made-up ZATCA: races, refusals and failures the real
 * sandbox cannot produce. No request leaves for ZATCA. Works under the
 * "simulation" environment, which nothing else on the dev branch uses, and
 * deletes its accounts after.
 *   bun scripts/zatca-flow-check.ts          (all parts; one run at a time)
 *   bun scripts/zatca-flow-check.ts 4,9      (some parts)
 */
import { eq, inArray, like } from 'drizzle-orm'
import pg from 'pg'
import { FIRST_INVOICE_PIH } from '@zatca/shared/zatca-phase2'
import { TEST_SIGNER_KEY, createTestCertificate } from '../../packages/shared/src/zatca-phase2/fixtures'
import { privateKeyToPem } from '../../packages/shared/src/zatca-phase2/keys'
import { scrubEvent } from '../src/lib/observability/scrub'

const dbUrl = process.env.DATABASE_URL ?? ''
if (process.env.ZATCA_ENV !== 'sandbox' || !dbUrl) throw new Error('Run this against the development database only')
process.env.ZATCA_ENV = 'simulation'

// ---- made-up ZATCA and storage -------------------------------------------------
const xmlFiles = new Map<string, string>()
let storeFails: (key: string) => boolean = () => false
declare const Bun: { plugin(p: { name: string; setup(build: { module(name: string, load: () => object): void }): void }): void }
Bun.plugin({
  name: 'worker-bindings',
  setup(build) {
    build.module('cloudflare:workers', () => ({
      loader: 'object',
      exports: {
        env: {
          ZATCA_XML: {
            put: async (k: string, v: string) => {
              if (storeFails(k)) throw new Error('storage is down')
              xmlFiles.set(k, v)
            },
            get: async (k: string) => (xmlFiles.has(k) ? { text: async () => xmlFiles.get(k)! } : null),
          },
        },
      },
    }))
    const none = () => ({})
    build.module('@sentry/cloudflare', () => ({
      loader: 'object',
      exports: {
        captureException: (e: Error, hint: object) => void reports.push(scrubEvent({ ...hint, exception: { values: [{ type: e.name, value: e.message }] } }) as unknown as Report),
        dedupeIntegration: none, eventFiltersIntegration: none, functionToStringIntegration: none, linkedErrorsIntegration: none, requestDataIntegration: none,
      },
    }))
  },
})
// What would reach Sentry, after the privacy filter.
type Report = { level?: string; tags: Record<string, string>; fingerprint?: string[] }
let reports: Report[] = []
let answer: 'accept' | 'refuse' | 'down' | 'unauthorized' | 'wrong-otp' = 'accept'
let calls: string[] = []
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input)
  if (!url.includes('zatca.gov.sa')) return realFetch(input, init)
  const doc = JSON.parse(String(init?.body)) as { uuid: string; invoice: string }
  calls.push(doc.uuid)
  const clearance = url.includes('/clearance/')
  if (answer === 'wrong-otp') return Response.json({ errors: [{ code: 'Invalid-OTP', message: 'OTP 654321 of 300000000000003 is wrong' }] }, { status: 400 })
  if (answer === 'unauthorized') return new Response('', { status: 401 })
  if (answer === 'down') return new Response('', { status: 503 })
  const refused = answer === 'refuse'
  return Response.json(
    {
      validationResults: { status: refused ? 'ERROR' : 'PASS', errorMessages: refused ? [{ code: 'BR-KSA-44', message: 'wrong' }] : [] },
      ...(clearance ? { clearanceStatus: refused ? 'NOT_CLEARED' : 'CLEARED', clearedInvoice: refused ? null : doc.invoice } : { reportingStatus: refused ? 'NOT_REPORTED' : 'REPORTED' }),
    },
    { status: refused ? 400 : 200 },
  )
}) as typeof fetch

const { db } = await import('../src/db')
const s = await import('../src/db/schema')
const { invoicesRouter } = await import('../src/integrations/trpc/routers/invoices')
const { zatcaRouter } = await import('../src/integrations/trpc/routers/zatca')
const { quotesRouter } = await import('../src/integrations/trpc/routers/quotes')
const { instantInvoiceRouter } = await import('../src/integrations/trpc/routers/instant-invoice')
const { claimChain, zatcaUsage } = await import('../src/lib/zatca/egs-store')
const { runZatcaSweep } = await import('../src/lib/zatca/resubmit')
const { r2XmlStore } = await import('../src/lib/zatca/xml-store')
const { keyRingFromProcessEnv, sealCredentialSecrets } = await import('../src/lib/zatca/credential-crypto')
const { startOfCurrentMonth } = await import('../src/lib/billing/free-plan')

/** Everything this script ever made, also by a run that was stopped halfway. */
async function cleanUp() {
  const owners = (await db.select({ id: s.user.id }).from(s.user).where(like(s.user.id, 'check-%'))).map((u) => u.id)
  if (!owners.length) return
  const units = (await db.select({ id: s.egsUnits.id }).from(s.egsUnits).where(inArray(s.egsUnits.businessId, owners))).map((u) => u.id)
  await db.delete(s.zatcaSubmissions).where(inArray(s.zatcaSubmissions.egsUnitId, units))
  await db.delete(s.zatcaReplacedDocuments).where(inArray(s.zatcaReplacedDocuments.egsUnitId, units))
  await db.update(s.invoices).set({ billingReferenceInvoiceId: null }).where(inArray(s.invoices.ownerId, owners))
  await db.delete(s.quotes).where(inArray(s.quotes.ownerId, owners))
  await db.delete(s.invoices).where(inArray(s.invoices.ownerId, owners))
  await db.delete(s.egsUnits).where(inArray(s.egsUnits.businessId, owners))
  await db.delete(s.user).where(inArray(s.user.id, owners))
}
await cleanUp()

const only = process.argv[2]
let failures = 0
const check = (label: string, ok: boolean, detail: unknown = '') => {
  if (!ok) failures += 1
  console.log(ok ? 'ok  ' : 'FAIL', label, ok ? '' : JSON.stringify(detail))
}
const code = async (p: Promise<unknown>) => p.then(() => 'OK', (e: Error) => e.message)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const DAY = 86_400_000

const VAT = '300000000000003'
const address = { street: 'King Fahd Road', buildingNumber: '1234', additionalNumber: null, district: 'Al Olaya', city: 'Riyadh', postalCode: '12211' }

/** One connected business with a customer that has a VAT number. */
async function shop(o: { pro?: boolean; autoSend?: boolean; certNotAfter?: Date; env?: 'sandbox' | 'simulation' | 'production' } = {}) {
  const id = `check-${crypto.randomUUID()}`
  await db.insert(s.user).values({ id, name: 'ZATCA check', email: `delivered+${id}@resend.dev` } as typeof s.user.$inferInsert)
  await db.insert(s.businesses).values({ id, ownerId: id, nameAr: 'مؤسسة قافتر', vatNumber: VAT, crNumber: '1010010000', ...address })
  await db.insert(s.clients).values({ id, ownerId: id, name: 'Buyer LLC', vatNumber: '310000000000003', country: 'SA', ...address })
  if (o.pro !== false) await db.insert(s.entitlements).values({ ownerId: id, plan: 'pro', status: 'active' })
  const notAfter = o.certNotAfter ?? new Date(Date.now() + 300 * DAY)
  const secrets = await sealCredentialSecrets(id, { privateKeyPem: privateKeyToPem(TEST_SIGNER_KEY), binarySecurityToken: 'token', secret: 'secret' }, keyRingFromProcessEnv())
  await db.insert(s.egsUnits).values({
    id, businessId: id, env: o.env ?? 'simulation', commonName: 'c', branchName: 'b', egsSerial: id, invoiceTypeFlags: '1100', location: 'l', industry: 'i',
    status: 'active', lastPih: FIRST_INVOICE_PIH, activeCredentialId: id, certNotAfter: notAfter, vatNumber: VAT, autoSend: o.autoSend ?? true,
  })
  await db.insert(s.zatcaCredentials).values({
    id, egsUnitId: id, kind: 'production', certificateB64: Buffer.from(createTestCertificate(TEST_SIGNER_KEY)).toString('base64'), publicKeyMatches: true, issuedAt: new Date(), notAfter, ...secrets,
  })
  const ctx = { userId: id, request: new Request('http://localhost') }
  const line = (unitPrice: string) => ({ description: 'Item', qty: '1', unitPrice, lineTotal: unitPrice })
  const money = (n: number) => ({ subtotal: n.toFixed(2), vatAmount: (n * 0.15).toFixed(2), total: (n * 1.15).toFixed(2) })
  return {
    id,
    invoices: invoicesRouter.createCaller(ctx),
    zatca: zatcaRouter.createCaller(ctx),
    quotes: quotesRouter.createCaller(ctx),
    instant: instantInvoiceRouter.createCaller(ctx),
    line,
    money,
    async create(over: { b2b?: boolean; amount?: number; status?: 'draft' | 'unpaid'; issueDate?: Date } = {}) {
      const n = over.amount ?? 100
      const row = await this.invoices.create({
        businessId: id, issueDate: (over.issueDate ?? new Date()).toISOString(), status: over.status ?? 'unpaid', ...money(n), lineItems: [{ ...line(n.toFixed(2)), sortOrder: 0 }],
        ...(over.b2b ? { clientId: id } : {}),
      })
      return row!.id
    },
    send(invoiceId: string) {
      return this.zatca.issueInvoice({ invoiceId })
    },
  }
}
const row = async (id: string) => (await db.select().from(s.invoices).where(eq(s.invoices.id, id)))[0]
const unit = async (id: string) => (await db.select().from(s.egsUnits).where(eq(s.egsUnits.id, id)))[0]!
const set = (id: string, v: Partial<typeof s.invoices.$inferInsert>) => db.update(s.invoices).set(v).where(eq(s.invoices.id, id))
const sweep = async (over: object = {}) => runZatcaSweep({ env: 'simulation', store: await r2XmlStore(), ...over })
/** Holds a row lock in another connection while `during` runs, as a slower request would. */
async function whileLocked(sql: string, params: unknown[], during: () => Promise<unknown>) {
  const c = new pg.Client({ connectionString: dbUrl })
  await c.connect()
  try {
    await c.query('begin')
    await c.query(sql, params)
    const running = during()
    running.catch(() => {})
    await wait(2500)
    await c.query('commit')
    return await running.then((v) => v, (e: Error) => e.message)
  } finally {
    await c.end()
  }
}

const part = async (n: string, title: string, run: () => Promise<void>) => {
  if (only && !only.split(',').includes(n)) return
  console.log(`\n${n}. ${title}`)
  answer = 'accept'
  storeFails = () => false
  process.env.ZATCA_ENV = 'simulation'
  try {
    await run()
  } catch (e) {
    check(`stopped: ${(e as Error).message}`, false, (e as Error).stack?.split('\n').slice(1, 4))
  }
}

try {
  await part('1', 'a test environment never changes the real invoice', async () => {
    const a = await shop()
    const id = await a.create({ b2b: true })
    await a.send(id)
    const signed = (await row(id))!
    await set(id, { zatcaParties: { ...signed.zatcaParties!, seller: { ...signed.zatcaParties!.seller, vatNumber: '399999999900003' } } })
    const got = await a.invoices.get({ id })
    check('the customer sees the real VAT number', got.business?.vatNumber === VAT, got.business?.vatNumber)
    check('and not the QR code of the test document', got.qrPayload === null, got.qrPayload?.slice(0, 20))
    check('the invoice is marked as a test', got.zatcaTest === true)
    check('so is its row in the list', (await a.invoices.list())[0]!.zatcaTest === true)
  })

  await part('2', 'the hourly job is fair', async () => {
    const stuck = await shop({ certNotAfter: new Date(Date.now() - DAY) })
    const busy = await shop()
    const other = await shop()
    const old = new Date(Date.now() - DAY)
    const queue = async (a: Awaited<ReturnType<typeof shop>>, n: number, createdAt: Date) => {
      const ids = Array.from({ length: n }, () => crypto.randomUUID())
      await db.insert(s.invoices).values(ids.map((id, i) => ({ id, ownerId: a.id, businessId: a.id, seqNumber: i + 1, status: 'unpaid' as const, ...a.money(100), zatcaStatus: 'queued' as const, createdAt, updatedAt: createdAt })))
      await db.insert(s.lineItems).values(ids.map((id) => ({ id, invoiceId: id, ...a.line('100.00') })))
      return ids
    }
    await queue(stuck, 100, new Date(old.getTime() - DAY))
    const many = await queue(busy, 30, old)
    const [mine] = await queue(other, 1, new Date(old.getTime() + 1000))
    // A signed one of the same shop that ZATCA has not received yet.
    answer = 'down'
    const pending = await other.create()
    await other.send(pending)
    await db.update(s.zatcaSubmissions).set({ requestedAt: old }).where(eq(s.zatcaSubmissions.invoiceId, pending))
    answer = 'accept'
    calls = []
    await sweep()
    check('a business with an expired certificate does not hold up another', (await row(mine!))!.zatcaStatus === 'reported', (await row(mine!))!.zatcaStatus)
    const sent = (await db.select().from(s.invoices).where(inArray(s.invoices.id, many))).filter((r) => r.icv).length
    check('one business gets a share of the run, not all of it', sent > 0 && sent < 30, sent)
    check('signed invoices waiting for ZATCA go first', calls[0] === (await row(pending))!.zatcaUuid, calls.indexOf((await row(pending))!.zatcaUuid!))
    calls = []
    await sweep({ budgetMs: 0 })
    check('no time left: nothing new is started', calls.length === 0, calls.length)
  })

  await part('3', 'a business invoice is held until ZATCA clears it', async () => {
    const test = await shop()
    const tested = await test.create({ b2b: true })
    check('connected to a test environment: not held', (await test.invoices.get({ id: tested })).zatcaHold === false)
    answer = 'refuse'
    await test.send(tested)
    check('nor when the test was refused', (await test.invoices.get({ id: tested })).zatcaHold === false)
    answer = 'accept'
    // Still the made-up ZATCA: no request leaves this machine.
    process.env.ZATCA_ENV = 'production'
    const now = (await test.invoices.list())[0]!
    check('tested before going live: locked, as the server refuses', now.locked === true && now.zatcaStatus === 'not_required', now)
    check('it does', (await code(test.invoices.delete({ id: tested }))) === 'INVOICE_LOCKED' && (await code(test.invoices.recalculate({ id: tested }))) === 'INVOICE_LOCKED')
    check('gone live since, not connected there: not held', (await test.invoices.get({ id: tested })).zatcaHold === false)
    const live = (o: { autoSend?: boolean } = {}) => shop({ ...o, env: 'production' })
    const hold = async (a: Awaited<ReturnType<typeof shop>>, id: string) => {
      const { zatcaHold } = await a.invoices.get({ id })
      const listed = (await a.invoices.list()).find((i) => i.id === id)?.zatcaHold
      if (listed !== zatcaHold) check('the list and the invoice page agree', false, { listed, zatcaHold })
      return zatcaHold
    }
    const a = await live({ autoSend: false })
    const id = await a.create({ b2b: true })
    check('automatic sending off: held', (await hold(a, id)) === true)
    check('a simplified invoice is not held', (await hold(a, await a.create())) === false)
    check('a draft is held', (await hold(a, await a.create({ b2b: true, status: 'draft' }))) === true)
    const b = await live()
    await db.update(s.clients).set({ city: null }).where(eq(s.clients.id, b.id))
    const bad = await b.create({ b2b: true })
    check('not sent because of missing customer details', (await code(b.send(bad))) === 'BUYER_NOT_READY')
    check('still held', (await hold(b, bad)) === true)
    await a.send(id)
    check('cleared: free to share', (await hold(a, id)) === false)
    const before = await a.create({ b2b: true })
    await set(before, { createdAt: new Date(Date.now() - 10 * DAY), zatcaStatus: 'not_required' })
    check('an invoice given out before the business connected is not held', (await hold(a, before)) === false)
    const open = await a.create({ b2b: true })
    delete process.env.ZATCA_ENV
    check('feature switched off: nothing is held', (await hold(a, open)) === false)
  })

  await part('4', 'credit notes never exceed the invoice', async () => {
    const a = await shop()
    const id = await a.create()
    await a.send(id)
    answer = 'refuse'
    const first = await a.zatca.createNote({ invoiceId: id, kind: 'credit-note', reason: 'Returned' })
    answer = 'accept'
    await a.zatca.createNote({ invoiceId: id, kind: 'credit-note', reason: 'Returned' })
    check('the refused note cannot be sent again after another took its place', (await code(a.send(first.noteId))) === 'CREDIT_EXCEEDS_INVOICE')
    check('and stays refused', (await row(first.noteId))!.zatcaStatus === 'rejected', (await row(first.noteId))!.zatcaStatus)
    const id2 = await a.create()
    await a.send(id2)
    answer = 'refuse'
    const x = await a.zatca.createNote({ invoiceId: id2, kind: 'credit-note', reason: 'Returned' })
    const y = await a.zatca.createNote({ invoiceId: id2, kind: 'credit-note', reason: 'Returned' })
    answer = 'accept'
    const both = await Promise.all([code(a.send(x.noteId)), code(a.send(y.noteId))])
    check('two refused notes sent at the same moment: one goes', both.filter((r) => r === 'OK').length === 1, both)
  })

  await part('5', 'signing keeps the date the user gave the invoice', async () => {
    const a = await shop()
    const issueDate = new Date(Date.now() - 40 * DAY)
    const id = await a.create({ issueDate })
    await a.send(id)
    const r = (await row(id))!
    check('issue date unchanged', r.issueDate.getTime() === issueDate.getTime(), r.issueDate)
    check('the e-invoice carries the day it was signed', r.issueDateKsa === new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10), r.issueDateKsa)
    check('and the earlier date as the supply date', r.supplyDate === new Date(issueDate.getTime() + 3 * 3_600_000).toISOString().slice(0, 10), r.supplyDate)
  })

  await part('6', 'changing the payment status never undoes a signature', async () => {
    const a = await shop()
    const id = await a.create()
    await whileLocked(`update invoices set zatca_status = 'reported', icv = 1 where id = $1`, [id], () => a.invoices.updateStatus({ id, status: 'draft' }))
    check('signed while the user pressed draft', (await row(id))!.zatcaStatus === 'reported', (await row(id))!.zatcaStatus)
    const back = await a.create()
    await a.invoices.updateStatus({ id: back, status: 'draft' })
    check('taken back to draft before sending: not sent', (await row(back))!.zatcaStatus === 'not_required')
    const race = await a.create()
    await whileLocked(`update invoices set status = 'draft', zatca_status = 'not_required' where id = $1`, [race], () => a.send(race))
    check('taken back to draft while being sent: not signed', (await row(race))!.icv === null, (await row(race))!.icv)
  })

  await part('7', 'old rounding does not block an invoice', async () => {
    const a = await shop()
    // Older code rounded VAT on 100.10 down.
    const oldQuote = async (owner: Awaited<ReturnType<typeof shop>>) => {
      const q = crypto.randomUUID()
      await db.insert(s.quotes).values({ id: q, ownerId: owner.id, businessId: owner.id, seqNumber: 1, subtotal: '100.10', vatAmount: '15.01', total: '115.11' })
      await db.insert(s.quoteLineItems).values({ id: q, quoteId: q, description: 'Item', qty: '1', unitPrice: '100.10', lineTotal: '100.10' })
      const made = (await owner.quotes.convertToInvoice({ id: q }))!
      return [made.vatAmount, made.total].join()
    }
    const tested = await oldQuote(a)
    check('a test connection never changes a converted quote', tested === '15.01,115.11', tested)
    process.env.ZATCA_ENV = 'production'
    const live = await oldQuote(await shop({ env: 'production' }))
    process.env.ZATCA_ENV = 'simulation'
    check('for a live connection a converted quote gets totals ZATCA accepts', live === '15.02,115.12', live)
    const q2 = crypto.randomUUID()
    // 1000 at 0.125: the price is saved as 0.13, the amounts the customer accepted are not.
    await db.insert(s.quotes).values({ id: q2, ownerId: a.id, businessId: a.id, seqNumber: 2, subtotal: '125.00', vatAmount: '18.75', total: '143.75' })
    await db.insert(s.quoteLineItems).values({ id: q2, quoteId: q2, description: 'Bolts', qty: '1000', unitPrice: '0.13', lineTotal: '125.00' })
    const bolts = await a.quotes.convertToInvoice({ id: q2 })
    check('an accepted quote never changes by more than a halala', bolts!.total === '143.75', bolts!.total)
    check('it cannot be sent, with the reason', (await code(a.send(bolts!.id))) === 'LINE_TOTALS_MISMATCH')
    check('and its total cannot be changed', (await code(a.invoices.recalculate({ id: bolts!.id }))) === 'LINE_TOTALS_MISMATCH' && (await row(bolts!.id))!.total === '143.75')
    const old = await a.create({ amount: 100.1 })
    await set(old, { vatAmount: '15.01', total: '115.11' })
    check('an older invoice is stopped with the reason', (await code(a.send(old))) === 'INVOICE_TOTALS_MISMATCH')
    await set(old, { status: 'paid' })
    check('a paid one is not changed', (await code(a.invoices.recalculate({ id: old }))) === 'INVOICE_LOCKED' && (await row(old))!.total === '115.11')
    await set(old, { status: 'unpaid' })
    const race = await whileLocked(`update invoices set status = 'paid' where id = $1`, [old], () => a.invoices.recalculate({ id: old }))
    check('nor one paid while the button was pressed', race === 'INVOICE_LOCKED' && (await row(old))!.total === '115.11', race)
    await set(old, { status: 'unpaid' })
    check('the user can correct it', (await code(a.invoices.recalculate({ id: old }))) === 'OK')
    check('and send it', (await code(a.send(old))) === 'OK')
    check('but never change a signed one', (await code(a.invoices.recalculate({ id: old }))) === 'INVOICE_LOCKED')
  })

  await part('8', 'the instant tool queues like the workspace', async () => {
    const a = await shop()
    const saved = await a.instant.save({
      sellerName: 'مؤسسة قافتر', sellerVat: VAT, sellerAddress: 'Riyadh', clientName: 'Walk-in', issueDate: new Date().toISOString(), seqNumber: 1,
      ...a.money(100), lineItems: [{ ...a.line('100.00'), sortOrder: 0 }],
    } as Parameters<typeof a.instant.save>[0])
    check('queued', (await row(saved.id))!.zatcaStatus === 'queued', (await row(saved.id))!.zatcaStatus)
  })

  await part('9', 'the free allowance counts the first signing month', async () => {
    const a = await shop({ pro: false })
    const id = await a.create()
    answer = 'refuse'
    await a.send(id)
    await set(id, { signedAt: new Date(startOfCurrentMonth().getTime() - DAY) })
    answer = 'accept'
    await a.send(id)
    check('refused last month, accepted now: no place taken this month', (await zatcaUsage(a.id, 'simulation')) === 0, await zatcaUsage(a.id, 'simulation'))
    for (let i = 0; i < 2; i++) await a.send(await a.create())
    const extra = crypto.randomUUID()
    const over = async (n: number) => {
      const iid = `${extra}-${n}`
      await db.insert(s.invoices).values({ id: iid, ownerId: a.id, businessId: a.id, seqNumber: 50 + n, status: 'unpaid', ...a.money(100), zatcaStatus: 'queued', updatedAt: new Date(Date.now() - DAY) })
      await db.insert(s.lineItems).values({ id: iid, invoiceId: iid, ...a.line('100.00') })
      return iid
    }
    const third = await over(1)
    const fourth = await over(2)
    await sweep()
    const states = [await row(third), await row(fourth)]
    const left = states.find((r) => !r!.icv)
    check('one place was left; the other invoice is not sent', states.filter((r) => r!.icv).length === 1, states.map((r) => r!.zatcaStatus))
    check('it says why', JSON.stringify(left?.zatcaLastError ?? '').includes('ZATCA_FREE_LIMIT'), left?.zatcaLastError)

    const b = await shop({ pro: false, autoSend: false })
    const more = async (n: number) => {
      const iid = crypto.randomUUID()
      await db.insert(s.invoices).values({ id: iid, ownerId: b.id, businessId: b.id, seqNumber: 50 + n, status: 'unpaid', ...b.money(100), zatcaStatus: 'draft' })
      await db.insert(s.lineItems).values({ id: iid, invoiceId: iid, ...b.line('100.00') })
      return iid
    }
    const refused = await more(0)
    answer = 'refuse'
    await b.send(refused)
    answer = 'accept'
    check('a refused invoice keeps its place', (await zatcaUsage(b.id, 'simulation')) === 1, await zatcaUsage(b.id, 'simulation'))
    const rest = [await code(b.send(await more(1))), await code(b.send(await more(2))), await code(b.send(await more(3)))]
    check('refused A, then B and C go and D does not', JSON.stringify(rest) === JSON.stringify(['OK', 'OK', 'ZATCA_FREE_LIMIT']), rest)
    check('A can still be corrected and sent', (await code(b.send(refused))) === 'OK')
    check('three in all, never four', (await zatcaUsage(b.id, 'simulation')) === 3, await zatcaUsage(b.id, 'simulation'))
  })

  await part('10', 'deleting while signing leaves no hole in the chain', async () => {
    const a = await shop()
    const id = await a.create()
    const r = (await row(id))!
    const c = { kind: 'invoice', prevIcv: 0, icv: 1, pih: FIRST_INVOICE_PIH, invoiceHash: 'h', uuid: crypto.randomUUID(), subtype: 'simplified', invoiceTypeName: '0200000', qrPayload: 'q', signedXmlKey: 'k', issueDateKsa: '2026-12-30', issueTimeKsa: '10:00:00', supplyDate: null, signedAt: new Date(), reportDueAt: null, parties: { seller: { nameAr: 'x', nameEn: null, vatNumber: null, crNumber: null, ...address }, buyer: null } } as const
    const ctx = { egsUnitId: a.id, credentialId: a.id, invoiceId: id, ownerId: a.id, env: 'simulation', replacesUuid: null, limit: null, fromStatus: r.zatcaStatus, credit: null } as const
    await whileLocked('delete from invoices where id = $1', [id], () => claimChain(ctx, c))
    check('the counter did not move for a deleted invoice', (await unit(a.id)).lastIcv === 0, (await unit(a.id)).lastIcv)
    const late = await a.create()
    const res = await whileLocked(`update invoices set zatca_status = 'signed', icv = 9 where id = $1`, [late], () => a.invoices.delete({ id: late }))
    check('deleting an invoice that was just signed is refused, not ignored', res === 'INVOICE_LOCKED' && Boolean(await row(late)), res)
  })

  await part('11', 'a storage failure after clearance loses nothing', async () => {
    const a = await shop()
    const id = await a.create({ b2b: true })
    storeFails = (k) => k.includes('-cleared')
    const sent = await code(a.send(id))
    const r = (await row(id))!
    check('the invoice is cleared', sent === 'OK' && r.zatcaStatus === 'cleared', [sent, r.zatcaStatus])
    const xml = await a.zatca.xml({ invoiceId: id }).then((x) => x.xml, (e: Error) => e.message)
    check('the stamped copy can still be downloaded', xml.includes('<Invoice'), xml.slice(0, 80))
    storeFails = () => false
    await sweep()
    const later = (await row(id))!
    check('the hourly job stores it', Boolean(later.clearedXmlKey && xmlFiles.has(later.clearedXmlKey)), later.clearedXmlKey)
    check('it is never sent to the browser with the invoice', !('clearedXmlPending' in (await a.invoices.get({ id }))) && !('clearedXmlPending' in (await a.invoices.list())[0]!))
  })

  await part('12', 'issuing a draft never sends it by itself', async () => {
    const a = await shop()
    const id = await a.create({ status: 'draft' })
    await a.invoices.updateStatus({ id, status: 'unpaid' })
    await set(id, { updatedAt: new Date(Date.now() - DAY) })
    calls = []
    await sweep()
    check('not queued, not sent', calls.length === 0 && (await row(id))!.icv === null, (await row(id))!.zatcaStatus)
    check('but shown as waiting to be sent', (await row(id))!.zatcaStatus === 'draft', (await row(id))!.zatcaStatus)
    check('the user can send it', (await code(a.send(id))) === 'OK')
  })
  await part('13', 'test notes change no figure, for the owner or the accountant', async () => {
    const { groupByMonth, isIssued, overallTotals } = await import('../src/lib/workspace/money-totals')
    const { seatRouter } = await import('../src/integrations/trpc/routers/seat')
    const accountant = await shop()
    const seat = seatRouter.createCaller({ userId: accountant.id, request: new Request('http://localhost') })
    const figures = async (a: Awaited<ReturnType<typeof shop>>) => {
      const mine = await a.invoices.list()
      const theirs = await seat.clientInvoices({ businessId: a.id })
      const client = (await seat.clients()).find((c) => c.businessId === a.id)!
      const sum = (rows: typeof mine | typeof theirs) => ({ all: overallTotals(rows), months: groupByMonth(rows).map(({ invoices: _, ...m }) => m) })
      check('owner and accountant see the same figures', JSON.stringify(sum(mine)) === JSON.stringify(sum(theirs)), [sum(mine), sum(theirs)])
      check('and the client list counts the same documents', client.invoiceCount === mine.filter(isIssued).length, [client.invoiceCount, mine.filter(isIssued).length])
      return overallTotals(mine)
    }
    for (const env of ['simulation', 'production'] as const) {
      process.env.ZATCA_ENV = env
      const a = await shop({ env })
      await db.insert(s.businessMembers).values({ id: a.id, businessId: a.id, accountantUserId: accountant.id, status: 'active', tokenHash: a.id, expiresAt: new Date(Date.now() + DAY), acceptedAt: new Date() })
      const id = await a.create()
      await a.send(id)
      await a.zatca.createNote({ invoiceId: id, kind: 'credit-note', reason: 'Returned' })
      await a.zatca.createNote({ invoiceId: id, kind: 'debit-note', reason: 'More', lines: [{ description: 'x', qty: '1', unitPrice: '10' }] })
      await a.create({ status: 'draft' })
      const now = await figures(a)
      check(`${env}: ${env === 'production' ? 'real notes count' : 'test notes do not count'}`, now.totalSales === (env === 'production' ? '11.50' : '115.00'), now)
      if (env === 'production') continue
      for (const later of ['production', '']) {
        process.env.ZATCA_ENV = later
        const then = await figures(a)
        check(`nor after moving to "${later}"`, then.totalSales === '115.00', then)
      }
    }
  })

  await part('14', 'each failure reaches Sentry once, without invoice data', async () => {
    const codes = () => reports.map((r) => `${r.level} ${r.tags.zatca_step}:${r.tags.zatca_code}`).join()
    const HOUR = 3_600_000
    /** Runs the hourly job as if the last try was hours ago. */
    const later = async (id: string) => {
      await db.update(s.zatcaSubmissions).set({ requestedAt: new Date(Date.now() - 3 * HOUR) }).where(eq(s.zatcaSubmissions.invoiceId, id))
      await set(id, { signedAt: new Date(Date.now() - 4 * HOUR) })
      await sweep()
    }
    const a = await shop()
    reports = []
    answer = 'refuse'
    const refused = await a.create({ b2b: true })
    await a.send(refused)
    check('a refusal, with ZATCA’s rule and the kind', codes() === 'error send:INVOICE_REFUSED' && reports[0]!.tags.zatca_rules === 'BR-KSA-44' && reports[0]!.tags.zatca_kind === 'standard-invoice', reports)
    await sweep()
    check('not again by the hourly job', reports.length === 1, codes())

    reports = []
    answer = 'down'
    const waiting = await a.create()
    await a.send(waiting)
    await later(waiting)
    check('nothing while ZATCA has only failed twice', reports.length === 0, codes())
    await later(waiting)
    check('the third failed try is reported', codes() === 'error send:ZATCA_UNAVAILABLE', codes())
    await later(waiting)
    await later(waiting)
    check('later tries are not', reports.length === 1, codes())

    reports = []
    const key = (await row(waiting))!.signedXmlKey!
    const xml = xmlFiles.get(key)!
    xmlFiles.delete(key)
    await later(waiting)
    await later(waiting)
    check('a stored XML that cannot be read: once', codes() === 'error send:UNEXPECTED', codes())
    xmlFiles.set(key, xml)

    reports = []
    const hour = Math.floor(Date.now() / HOUR) * HOUR
    await set(waiting, { reportDueAt: new Date(hour - 60_000) })
    await sweep()
    await sweep({ now: new Date(Date.now() + HOUR) })
    check('past 24 hours: by one run only', reports.filter((r) => r.tags.zatca_code === 'PAST_24_HOURS').length === 1, codes())

    answer = 'accept'
    await later(waiting)
    const b = await shop()
    reports = []
    answer = 'unauthorized'
    const first = await b.create()
    await b.send(first)
    await later(first)
    await later(first)
    check('a refused certificate: once', codes() === 'error send:CERTIFICATE_REFUSED', codes())

    answer = 'accept'
    const c = await shop({ pro: false })
    // Saved in an earlier month, so only the ZATCA limit counts here.
    const saved = async (over = {}) => {
      const id = await c.create(over)
      await set(id, { createdAt: new Date(Date.now() - 60 * DAY) })
      return id
    }
    const wrong = await saved({ b2b: true })
    await db.update(s.clients).set({ city: null }).where(eq(s.clients.id, c.id))
    reports = []
    await code(c.send(wrong))
    check('an incomplete customer is a warning', codes() === 'warning sign:BUYER_NOT_READY' && reports[0]!.tags.zatca_kind === 'standard-invoice', reports)
    for (let i = 0; i < 3; i++) await c.send(await saved())
    reports = []
    const fourth = await code(c.send(await saved()))
    check('the free limit is not reported', fourth === 'ZATCA_FREE_LIMIT' && reports.length === 0, [fourth, codes()])

    storeFails = (k) => k.endsWith('-cleared.xml')
    await a.send(await a.create({ b2b: true }))
    check('a stamped copy that could not be stored', codes() === 'error stamped_copy:STAMPED_XML_NOT_STORED', codes())
    storeFails = () => true
    reports = []
    const queued = await a.create()
    await set(queued, { updatedAt: new Date(Date.now() - DAY) })
    await sweep()
    await set(queued, { updatedAt: new Date(Date.now() - DAY) })
    await sweep()
    check('an unexpected error while signing: once, though the job tries again', codes() === 'error sign:UNEXPECTED' && (await row(queued))!.zatcaStatus === 'queued', codes())
    storeFails = () => false
    answer = 'wrong-otp'
    const all = reports
    reports = []
    const d = await shop()
    await db.update(s.egsUnits).set({ egsSerial: `1-Qaftr|2-Web|3-${crypto.randomUUID()}` }).where(eq(s.egsUnits.id, d.id))
    const renewed = await code(d.zatca.renew({ otp: '654321' }))
    await db.update(s.egsUnits).set({ status: 'revoked' }).where(eq(s.egsUnits.id, d.id))
    const connected = await code(d.zatca.onboard({ otp: '654321', industry: 'Retail' }))
    check('a wrong code is a warning', renewed === 'OTP_REJECTED' && connected === 'OTP_REJECTED' && codes() === 'warning renew:OTP_REJECTED,warning connect:OTP_REJECTED', [renewed, connected, codes()])
    check('with ZATCA’s own code', reports.every((r) => r.tags.zatca_rules === 'Invalid-OTP'), reports)
    reports.push(...all)
    check('nothing but codes', !/Buyer LLC|654321|3[01]0{12}3|قافتر/.test(JSON.stringify(reports)), reports)
  })
} finally {
  await cleanUp()
}
console.log(failures ? `\n${failures} failed` : '\nall passed')
process.exit(failures ? 1 : 0)
