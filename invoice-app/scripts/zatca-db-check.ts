/**
 * Checks the ZATCA database statements against a real Postgres (the dev branch):
 * chain races, the free allowance, replaced documents and late answers.
 * No call to ZATCA. Creates one made-up account and deletes everything after.
 *   bun scripts/zatca-db-check.ts
 */
import { eq, sql } from 'drizzle-orm'
import { FIRST_INVOICE_PIH } from '@zatca/shared/zatca-phase2'
import { db } from '../src/db'
import { businesses, egsUnits, invoices, user, zatcaReplacedDocuments, zatcaSubmissions } from '../src/db/schema'
import { startOfCurrentMonth } from '../src/lib/billing/free-plan'
import { claimChain, saveOutcome, zatcaUsage } from '../src/lib/zatca/egs-store'
import type { ChainClaim, IssueOutcome } from '../src/lib/zatca/issue'

if (process.env.ZATCA_ENV !== 'sandbox') throw new Error('Run this against the development database only')
const id = crypto.randomUUID()
let failures = 0
const check = (label: string, ok: boolean, detail: unknown = '') => {
  if (!ok) failures += 1
  console.log(ok ? 'ok  ' : 'FAIL', label, ok ? '' : JSON.stringify(detail))
}
const party = { vatNumber: null, street: null, buildingNumber: null, additionalNumber: null, district: null, city: null, postalCode: null }
const chain = async () => (await db.select().from(egsUnits).where(eq(egsUnits.id, id)))[0]!
const get = async (n: number) => (await db.select().from(invoices).where(eq(invoices.id, `${id}-${n}`)))[0]!
let seq = 0
const add = async (kind: ChainClaim['kind'] = 'invoice') => {
  const n = ++seq
  await db.insert(invoices).values({ id: `${id}-${n}`, ownerId: id, businessId: id, seqNumber: n, subtotal: '1', vatAmount: '0.15', total: '1.15', zatcaKind: kind })
  return n
}
const claimOf = (prevIcv: number, pih: string, kind: ChainClaim['kind'] = 'invoice'): ChainClaim => ({
  kind, prevIcv, icv: prevIcv + 1, pih, invoiceHash: `hash-${prevIcv + 1}-${crypto.randomUUID().slice(0, 4)}`, uuid: crypto.randomUUID(), subtype: 'simplified',
  invoiceTypeName: '0200000', qrPayload: 'q', signedXmlKey: 'k', issueDateKsa: '2026-12-30', issueTimeKsa: '10:00:00', supplyDate: null,
  signedAt: new Date(), reportDueAt: new Date(), parties: { seller: { ...party, nameAr: 'x', nameEn: null, crNumber: null }, buyer: null },
})
const attempt = async (n: number, c: ChainClaim, limit: number | null, replacesUuid: string | null = null, credentialId = 'cred') =>
  claimChain({ egsUnitId: id, credentialId, invoiceId: `${id}-${n}`, ownerId: id, env: 'sandbox', replacesUuid, fromStatus: replacesUuid ? 'rejected' : 'not_required', credit: null, limit }, c)
const next = async (n: number, limit: number | null, replaces: string | null = null, kind: ChainClaim['kind'] = 'invoice') => {
  const u = await chain()
  const c = claimOf(u.lastIcv, u.lastPih, kind)
  return { won: await attempt(n, c, limit, replaces), c }
}
const outcome = (status: IssueOutcome['status'], over: Partial<IssueOutcome> = {}): IssueOutcome => ({
  status, endpoint: 'reporting', attempt: 1, httpStatus: 200, submissionStatus: 'PASS', warnings: [], errors: [], credentialRejected: false, requestedAt: new Date(), respondedAt: new Date(), ...over,
})

try {
  await db.insert(user).values({ id, name: 'ZATCA check', email: `delivered+${id}@resend.dev` } as typeof user.$inferInsert)
  await db.insert(businesses).values({ id, ownerId: id, nameAr: 'x' })
  const unit = { id, businessId: id, env: 'sandbox' as const, commonName: 'c', branchName: 'b', egsSerial: 's', invoiceTypeFlags: '1100', location: 'l', industry: 'i', status: 'active' as const, lastPih: FIRST_INVOICE_PIH, activeCredentialId: 'cred' }
  await db.insert(egsUnits).values(unit)
  const second = await db.insert(egsUnits).values({ ...unit, id: `${id}-b`, egsSerial: 's2' }).then(() => true, () => false)
  check('a business cannot have two live devices', !second)

  const five = await Promise.all([1, 2, 3, 4, 5].map(() => add()))
  const start = await chain()
  const race = await Promise.all(five.map((n) => attempt(n, claimOf(start.lastIcv, start.lastPih), null)))
  check('five invoices race for one position: exactly one wins', race.filter(Boolean).length === 1 && (await chain()).lastIcv === 1, race)
  const winner = five[race.indexOf(true)]!
  const losers = five.filter((n) => n !== winner)

  const u1 = await chain()
  const same = claimOf(u1.lastIcv, u1.lastPih)
  check('claim', await attempt(losers[0]!, same, 3))
  check('repeating a claim whose answer was lost still counts as ours', await attempt(losers[0]!, same, 3))
  check('and does not move the chain twice', (await chain()).lastIcv === 2)

  // Two places are taken; two invoices now want the last one, each retrying as the app does.
  const greedy = async (n: number) => {
    for (let i = 0; i < 6; i++) if ((await next(n, 3)).won) return true
    return false
  }
  const last = await Promise.all([greedy(losers[1]!), greedy(losers[2]!)])
  check('two invoices race for the last free place: one gets it', last.filter(Boolean).length === 1 && (await zatcaUsage(id, 'sandbox')) === 3, last)
  const blocked = losers[1 + last.indexOf(false)]!
  check('fourth free invoice is refused', !(await next(blocked, 3)).won)
  for (const kind of ['credit-note', 'debit-note'] as const) {
    check(`a ${kind} is still allowed at the limit`, (await next(await add(kind), null, null, kind)).won)
  }
  check('and notes take no place', (await zatcaUsage(id, 'sandbox')) === 3)

  // Month rollover: age two of the three places to the last moment of last month.
  const lastMonth = new Date(startOfCurrentMonth().getTime() - 1000)
  const setSigned = (n: number, signedAt: Date) => db.update(invoices).set({ signedAt }).where(eq(invoices.id, `${id}-${n}`))
  const held = five.filter((n) => n !== blocked)
  await setSigned(held[0]!, lastMonth)
  check('an invoice sent last month frees its place this month', (await zatcaUsage(id, 'sandbox')) === 2)
  const aged = await get(held[0]!)
  await saveOutcome(id, aged.id, aged.zatcaUuid!, outcome('signed', { httpStatus: 0 }))
  check('retrying it this month does not count it again', (await zatcaUsage(id, 'sandbox')) === 2)
  await setSigned(held[0]!, startOfCurrentMonth())
  check('the first moment of this month counts', (await zatcaUsage(id, 'sandbox')) === 3)
  const again = await get(held[0]!)
  await saveOutcome(id, again.id, again.zatcaUuid!, outcome('signed', { httpStatus: 0 }))
  check('retrying in the same month counts once', (await zatcaUsage(id, 'sandbox')) === 3)

  const w = await get(winner)
  await saveOutcome(id, w.id, w.zatcaUuid!, outcome('rejected', { httpStatus: 400, lastError: { codes: ['X'], messages: [], retryable: false, httpStatus: 400 } }))
  check('a refused invoice keeps its place', (await zatcaUsage(id, 'sandbox')) === 3)
  check('so no other invoice can take it', !(await next(blocked, 3)).won)
  check('Pro can send it', (await next(blocked, null)).won)
  const redo = await next(winner, null, w.zatcaUuid)
  check('the refused invoice can be sent again even with no place left', redo.won)
  const [old] = await db.select().from(zatcaReplacedDocuments).where(eq(zatcaReplacedDocuments.invoiceId, w.id))
  check('the refused document is kept with its counter', old?.icv === w.icv && old.zatcaUuid === w.zatcaUuid && old.invoiceHash === w.invoiceHash, old)
  check('a second click on send again changes nothing', !(await next(winner, null, w.zatcaUuid)).won)

  await saveOutcome(id, w.id, w.zatcaUuid!, outcome('reported'))
  check('a late answer for the replaced document is ignored', (await get(winner)).zatcaStatus === 'signed')
  await saveOutcome(id, w.id, redo.c.uuid, outcome('reported', { reportedAt: new Date() }))
  await saveOutcome(id, w.id, redo.c.uuid, outcome('signed', { httpStatus: 0 }))
  check('a failed retry never undoes an acceptance', (await get(winner)).zatcaStatus === 'reported')

  const p = await get(blocked)
  await saveOutcome(id, p.id, p.zatcaUuid!, outcome('signed', { httpStatus: 401, credentialRejected: true }))
  check('401 flags the device and keeps the invoice', Boolean((await chain()).credentialRejectedAt) && (await get(blocked)).zatcaStatus === 'signed')
  await saveOutcome(id, p.id, p.zatcaUuid!, outcome('reported'))
  check('an accepted document clears the flag', (await chain()).credentialRejectedAt === null)
  const x = await add()
  const u = await chain()
  check('a document signed with a replaced certificate cannot enter the chain', !(await attempt(x, claimOf(u.lastIcv, u.lastPih), null, null, 'old')))

  const rows = (await db.execute(sql`
    SELECT icv, pih, invoice_hash FROM invoices WHERE egs_unit_id = ${id} AND icv IS NOT NULL
    UNION ALL SELECT icv, pih, invoice_hash FROM zatca_replaced_documents WHERE egs_unit_id = ${id} ORDER BY icv`)).rows as Array<{ icv: number; pih: string; invoice_hash: string }>
  const whole = rows.every((r, i) => r.icv === i + 1 && r.pih === (i ? rows[i - 1]!.invoice_hash : FIRST_INVOICE_PIH))
  check(`the chain has no gap or fork (${rows.length} documents)`, whole && rows.length === u.lastIcv, rows)
} finally {
  await db.delete(zatcaSubmissions).where(eq(zatcaSubmissions.egsUnitId, id))
  await db.delete(zatcaReplacedDocuments).where(eq(zatcaReplacedDocuments.egsUnitId, id))
  await db.delete(invoices).where(eq(invoices.ownerId, id))
  await db.delete(egsUnits).where(eq(egsUnits.businessId, id))
  await db.delete(user).where(eq(user.id, id))
}
console.log(failures ? `${failures} failed` : 'all passed')
process.exit(failures ? 1 : 0)
