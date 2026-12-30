// @vitest-environment node
// With the real Sentry SDK: what leaves the Worker when a ZATCA step fails.
import { afterEach, expect, it, vi } from 'vitest'
import { withSentry } from '@sentry/cloudflare'
import { reportZatcaFailure, serverSentryOptions } from './server'

afterEach(() => vi.unstubAllGlobals())

it('sends one scrubbed, grouped event for a failure in the hourly job', async () => {
  const sent: string[] = []
  vi.stubGlobal('fetch', async (_url: unknown, init: { body: unknown }) => {
    sent.push(typeof init.body === 'string' ? init.body : new TextDecoder().decode(init.body as Uint8Array))
    return new Response('{}')
  })
  const work: Array<Promise<unknown>> = []
  const ctx = { waitUntil: (p: Promise<unknown>) => void work.push(p), passThroughOnException() {} }
  const worker = withSentry(
    () => serverSentryOptions({ SENTRY_DSN: 'https://abc@o1.ingest.de.sentry.io/2' }, { isDev: false, mode: 'production', release: 'r1' }),
    {
      async scheduled() {
        const error = new Error('Buyer Noor Trading 300000000000003 <cbc:ID>INV-1</cbc:ID>')
        reportZatcaFailure({ step: 'send', code: 'INVOICE_REFUSED', env: 'production', kind: 'standard-invoice', rules: ['BR-KSA-44', 'Noor Trading'], error })
      },
    } as never,
  ) as unknown as { scheduled(c: object, env: object, ctx: object): Promise<void> }
  await worker.scheduled({ cron: '0 * * * *', scheduledTime: 0 }, {}, ctx)
  await Promise.all(work)

  expect(sent).toHaveLength(1)
  const event = JSON.parse(sent[0]!.split('\n')[2]!) as Record<string, unknown>
  expect(event).toMatchObject({
    level: 'error',
    fingerprint: ['zatca', 'send', 'INVOICE_REFUSED'],
    tags: { source: 'zatca', zatca_step: 'send', zatca_code: 'INVOICE_REFUSED', zatca_env: 'production', zatca_kind: 'standard-invoice', zatca_rules: 'BR-KSA-44' },
    exception: { values: [{ type: 'ZatcaFailure', value: 'ZATCA send: INVOICE_REFUSED (Error)' }] },
  })
  expect(sent[0]).not.toMatch(/Noor|300000000000003|cbc:ID|INV-1/)
})
