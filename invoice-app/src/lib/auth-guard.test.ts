import { describe, expect, it } from 'vitest'
import { buildSignedOutRedirect, safeSignInTarget } from './auth-guard'

describe('buildSignedOutRedirect', () => {
  it('asks signed-out visitors to sign in and remembers the page, keeping English', () => {
    expect(buildSignedOutRedirect({ lang: 'en' }, '/workspace/invoices')).toEqual({
      to: '/',
      search: { lang: 'en', signin: '/workspace/invoices' },
    })
  })

  it('leaves lang out for Arabic and falls back to the workspace', () => {
    expect(buildSignedOutRedirect({})).toEqual({ to: '/', search: { signin: '/workspace' } })
    expect(buildSignedOutRedirect(undefined, '/somewhere')).toEqual({ to: '/', search: { signin: '/workspace' } })
  })
})

describe('safeSignInTarget', () => {
  it.each(['/workspace', '/workspace/invoices/3f2a-b1', '/invoices'])('allows %s', (path) => {
    expect(safeSignInTarget(path)).toBe(path)
  })

  it.each(['https://evil.test', '//evil.test', '/workspace/../api', '/workspace//evil.test', '/workspaces', '/pricing', undefined, 5])(
    'rejects %s',
    (path) => {
      expect(safeSignInTarget(path)).toBeUndefined()
    },
  )
})
