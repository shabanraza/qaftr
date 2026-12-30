/**
 * Worker error reporting. server.ts wraps the handlers with `withSentry` using
 * these options; the capture helpers do nothing while Sentry is off.
 */
import {
  captureException,
  dedupeIntegration,
  eventFiltersIntegration,
  functionToStringIntegration,
  linkedErrorsIntegration,
  requestDataIntegration,
} from '@sentry/cloudflare'
import type { CloudflareOptions } from '@sentry/cloudflare'
import { isNotFound } from '@tanstack/react-router'
import { sanitizeClientMessage } from '#/integrations/trpc/errors'
import { buildRelease, resolveSentryConfig, sharedSentryOptions } from './options'
import type { SentryEnvInput } from './options'

function readBuildEnv(): SentryEnvInput {
  return {
    dsn: import.meta.env.VITE_SENTRY_DSN as string | undefined,
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined,
    release: buildRelease(),
    isDev: import.meta.env.DEV,
    mode: import.meta.env.MODE,
  }
}

/** Worker variables (`SENTRY_DSN`, `SENTRY_ENVIRONMENT`) override the build. */
export function serverSentryOptions(
  env: unknown,
  build: SentryEnvInput = readBuildEnv(),
): CloudflareOptions & { enabled: boolean } {
  const vars = (env ?? {}) as { SENTRY_DSN?: string; SENTRY_ENVIRONMENT?: string }
  const config = resolveSentryConfig({
    ...build,
    dsn: vars.SENTRY_DSN || build.dsn,
    environment: vars.SENTRY_ENVIRONMENT || build.environment,
  })
  // Explicit, so the SDK does not pick SENTRY_DSN up by itself.
  if (!config) return { enabled: false }
  return {
    ...sharedSentryOptions(config),
    enabled: true,
    // No fetch, HTTP server or console instrumentation. Request data is only
    // used for the method and path (scrub.ts drops the rest).
    integrations: [
      dedupeIntegration(),
      eventFiltersIntegration(),
      functionToStringIntegration(),
      linkedErrorsIntegration(),
      requestDataIntegration(),
    ],
  }
}

export function captureServerError(error: unknown, source: string): void {
  captureException(error, { tags: { source } })
}

export interface ZatcaFailureReport {
  step: 'connect' | 'renew' | 'queue' | 'sign' | 'send' | 'stamped_copy' | 'deadline' | 'hourly_job'
  /** Our own code, e.g. INVOICE_REFUSED. */
  code: string
  env: string | null
  level?: 'error' | 'warning'
  /** standard-invoice, simplified-credit-note… */
  kind?: string
  /** ZATCA's rule codes, never its messages: those may repeat invoice values. */
  rules?: string[]
  /** An error we did not expect. Its type and place are sent, not its text. */
  error?: unknown
}

const reported = new WeakSet<object>()

/**
 * A ZATCA failure the app handled itself, so nothing else would report it.
 * One issue per step and code, however many users have it. Never throws.
 */
export function reportZatcaFailure(f: ZatcaFailureReport): void {
  try {
    const cause = f.error instanceof Error ? f.error : null
    const failure = new Error(`ZATCA ${f.step}: ${f.code}${cause ? ` (${cause.constructor.name})` : ''}`)
    failure.name = 'ZatcaFailure'
    if (cause) {
      const frames = (cause.stack ?? '').split('\n').filter((line) => /^\s+at .*:\d+:\d+\)?$/.test(line))
      failure.stack = [`${failure.name}: ${failure.message}`, ...frames].join('\n')
      reported.add(cause)
    }
    const rules = [...new Set(f.rules ?? [])].slice(0, 3).join(',')
    captureException(failure, {
      level: f.level ?? 'error',
      fingerprint: ['zatca', f.step, f.code],
      tags: {
        source: 'zatca',
        zatca_step: f.step,
        zatca_code: f.code,
        ...(f.env ? { zatca_env: f.env } : {}),
        ...(f.kind ? { zatca_kind: f.kind } : {}),
        ...(rules ? { zatca_rules: rules } : {}),
      },
    })
  } catch (e) {
    console.error('[zatca] failure not reported', (e as Error).message)
  }
}

/**
 * tRPC catches procedure errors itself. Report the unexpected ones; expected
 * business codes (free limit, invalid profile…) are not bugs.
 */
export function captureTrpcError({
  error,
  path,
}: {
  error: { code: string; message: string; cause?: unknown }
  path?: string
}): void {
  if (error.code !== 'INTERNAL_SERVER_ERROR') return
  const code = sanitizeClientMessage(error.message)
  if (code !== 'INTERNAL_ERROR' && !/_(FAILED|UNAVAILABLE)$/.test(code)) return
  if (error.cause instanceof Error && reported.has(error.cause)) return
  captureException(error.cause ?? error, {
    tags: { source: 'trpc', trpc_path: path ?? 'unknown' },
  })
}

/** Loader errors during server rendering are turned into an error page. */
export function captureRouteErrors(
  matches: ReadonlyArray<{ status: string; error?: unknown }>,
): void {
  for (const match of matches) {
    if (match.status === 'error') captureServerError(match.error, 'ssr')
  }
}

/**
 * Global request middleware (src/start.ts). TanStack Start turns a thrown error
 * into a 500 response itself, so the Worker-level wrapper never sees it.
 */
export async function reportRequestErrors<R extends { response: Response }>(
  pathname: string,
  next: () => R | PromiseLike<R>,
): Promise<R> {
  let result: R
  try {
    result = await next()
  } catch (error) {
    // Redirects are thrown as responses.
    if (!(error instanceof Response)) captureServerError(error, 'request')
    throw error
  }
  // Better Auth and webhooks answer their own failures with a 5xx. tRPC, server
  // functions and page rendering report the error itself.
  if (/^\/api\/(?!trpc)/.test(pathname) && result.response.status >= 500) {
    const route = pathname.split('/').slice(0, 3).join('/')
    captureServerError(new Error(`${route} responded ${result.response.status}`), 'request')
  }
  return result
}

/**
 * Global server function middleware (src/start.ts). Server functions serialise a
 * thrown error into the response, so this is the only place with the original.
 */
export async function reportServerFnErrors<R>(next: () => R | PromiseLike<R>): Promise<R> {
  try {
    return await next()
  } catch (error) {
    // Redirects and not-found are control flow.
    if (!(error instanceof Response) && !isNotFound(error)) {
      captureServerError(error, 'server_fn')
    }
    throw error
  }
}
