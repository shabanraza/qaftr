import type { MarketingSearch } from '#/lib/marketing/lang'

const PRIVATE_PATH = /^\/(?:workspace|invoices)(?:\/[\w-]+)*$/

/** A private page of ours to open after signing in; anything else (other sites, odd paths) is dropped. */
export function safeSignInTarget(path: unknown): string | undefined {
  return typeof path === 'string' && PRIVATE_PATH.test(path) ? path : undefined
}

/**
 * Where signed-out visitors to private pages (/workspace, /invoices) go: the
 * home page with the sign-in dialog open, keeping English if they were on it.
 * `signin` is the page they wanted, opened once they are signed in.
 */
export function buildSignedOutRedirect(search: MarketingSearch | undefined, pathname?: string) {
  return {
    to: '/' as const,
    search: {
      ...(search?.lang === 'en' ? { lang: 'en' as const } : {}),
      signin: safeSignInTarget(pathname) ?? '/workspace',
    },
  }
}
