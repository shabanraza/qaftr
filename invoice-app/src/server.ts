/**
 * Worker entry: TanStack Start's request handler plus the cron trigger that
 * resends signed invoices ZATCA has not accepted yet (lib/zatca/resubmit.ts) and,
 * once a day, sends the one-week reminder email (lib/email/nudge.ts) and Pro
 * payment reminders (lib/email/payment-reminders.ts). All are wrapped for error reporting (off without a Sentry DSN).
 */
import { withSentry } from '@sentry/cloudflare'
import {
  createStartHandler,
  defaultStreamHandler,
} from '@tanstack/react-start/server'
import {
  captureRouteErrors,
  captureServerError,
  reportZatcaFailure,
  serverSentryOptions,
} from '#/lib/observability/server'
import { resolveZatcaEnv } from '#/lib/zatca/egs-records'
import { runZatcaSweep } from '#/lib/zatca/resubmit'
import { r2XmlStore } from '#/lib/zatca/xml-store'
import { handleFetch } from '#/lib/worker-fetch'
import { emailSiteUrl } from '#/lib/email/auth-hooks'
import { runNudge, shouldRunNudge } from '#/lib/email/nudge'
import { findNudgeCandidates, markNudgeSent } from '#/lib/email/nudge-db'
import { runPaymentReminders, shouldRunPaymentReminders } from '#/lib/email/payment-reminders'
import { claimReminders, findDueReminders, logReminders, releaseReminders } from '#/lib/email/payment-reminders-db'
import { sendEmail } from '#/lib/email/send'

const startHandler = createStartHandler((ctx) => {
  captureRouteErrors(ctx.router.state.matches)
  return defaultStreamHandler(ctx)
})

interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void
}

async function scheduledSweep(): Promise<void> {
  const env = resolveZatcaEnv(process.env)
  if (!env) return
  await runZatcaSweep({ env, store: await r2XmlStore() })
}

/** Once a day (06:00 UTC run): one reminder to users whose only invoice is a week old. */
async function scheduledNudge(now: Date): Promise<void> {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret || !shouldRunNudge(now)) return
  const summary = await runNudge({
    findCandidates: findNudgeCandidates,
    markSent: markNudgeSent,
    send: sendEmail,
    siteUrl: emailSiteUrl(),
    secret,
    now,
  })
  console.log('[email] nudge run', JSON.stringify(summary))
}

/** Once a day, an hour after the nudge: reminds customers of Pro businesses about due invoices. */
async function scheduledPaymentReminders(now: Date): Promise<void> {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret || !shouldRunPaymentReminders(now)) return
  const summary = await runPaymentReminders({
    findDue: findDueReminders,
    claim: claimReminders,
    release: releaseReminders,
    log: logReminders,
    send: sendEmail,
    siteUrl: emailSiteUrl(),
    secret,
    now,
  })
  console.log('[email] payment reminders', JSON.stringify(summary))
}

const worker = {
  fetch: (request: Request, _env: unknown, ctx: WorkerContext) =>
    handleFetch(request, ctx, startHandler),
  // Awaited, not handed to waitUntil: withSentry closes the error reporter two
  // seconds after this returns, and a run may take minutes.
  async scheduled(controller: { scheduledTime?: number }) {
    await Promise.all([
      scheduledSweep().catch((e: unknown) => {
        reportZatcaFailure({ step: 'hourly_job', code: 'JOB_CRASHED', env: process.env.ZATCA_ENV ?? null, error: e })
        console.error('[zatca] sweep crashed', (e as Error).message)
      }),
      scheduledNudge(new Date(controller.scheduledTime ?? Date.now())).catch((e: unknown) => {
        captureServerError(e, 'cron')
        console.error('[email] nudge crashed', (e as Error).message)
      }),
      scheduledPaymentReminders(new Date(controller.scheduledTime ?? Date.now())).catch((e: unknown) => {
        captureServerError(e, 'cron')
        console.error('[email] payment reminders crashed', (e as Error).message)
      }),
    ])
  },
}

// `never`: withSentry is typed for Cloudflare's handler shape, which this satisfies.
export default withSentry(serverSentryOptions, worker as never)
