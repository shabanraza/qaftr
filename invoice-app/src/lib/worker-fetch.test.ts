import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { handleFetch, isUnknownApiPath } from './worker-fetch'

const src = resolve(process.cwd(), 'src')
const request = (path: string, method = 'GET') =>
  new Request(`https://qaftr.com${path}`, { method })
const context = () => ({ waitUntil: vi.fn<(p: Promise<unknown>) => void>() })

describe('requests that outlive their visitor', () => {
  // TanStack Start shares pending loads between requests. If the request that
  // started one is cancelled, it never settles and later pages hang (QAFTR-WEB-2).
  it('keeps the request alive until the handler has finished', async () => {
    let finish!: (response: Response) => void
    const pending = new Promise<Response>((r) => (finish = r))
    const ctx = context()
    const result = handleFetch(request('/privacy'), ctx, () => pending)

    expect(ctx.waitUntil).toHaveBeenCalledOnce()
    let settled = false
    const kept = ctx.waitUntil.mock.calls[0][0].then(() => (settled = true))
    await new Promise((r) => setTimeout(r, 0))
    expect(settled).toBe(false)

    const response = new Response('ok')
    finish(response)
    await kept
    expect(await result).toBe(response)
  })

  it('passes a handler failure to the caller only', async () => {
    const ctx = context()
    const result = handleFetch(request('/'), ctx, () => Promise.reject(new Error('boom')))
    await expect(result).rejects.toThrow('boom')
    await expect(ctx.waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
  })
})

describe('unknown API paths', () => {
  // Scanners POSTing here got a 500 from TanStack Start (QAFTR-WEB-3).
  it.each(['/api', '/api/', '/api/gql', '/api/graphql', '/api/webhooks', '/api/webhooks/other', '/api/authx'])(
    'answers 404 for %s without running the app',
    async (path) => {
      const handle = vi.fn(async () => new Response('app'))
      const response = await handleFetch(request(path, 'POST'), context(), handle)
      expect(response.status).toBe(404)
      expect(handle).not.toHaveBeenCalled()
    },
  )

  it.each([
    '/api/auth',
    '/api/auth/get-session',
    '/api/trpc/clients.list',
    '/api/webhooks/polar',
    '/api/webhooks/polar/',
    '/API/Webhooks/RevenueCat',
    '/',
    '/apis',
    '/guides/api',
  ])('leaves %s to the app', (path) => {
    expect(isUnknownApiPath(path)).toBe(false)
  })

  it('knows every API route file', () => {
    const paths = readdirSync(resolve(src, 'routes'), { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file))
      .flatMap((file) => {
        const match = readFileSync(resolve(src, 'routes', file), 'utf8').match(
          /createFileRoute\(\s*['"](\/api[^'"]*)['"]/,
        )
        return match ? [match[1].replace('$', 'anything')] : []
      })
    expect(paths.length).toBeGreaterThanOrEqual(4)
    for (const path of paths) expect(isUnknownApiPath(path), path).toBe(false)
  })

  it('is what the Worker serves requests with', () => {
    const server = readFileSync(resolve(src, 'server.ts'), 'utf8')
    expect(server).toContain('handleFetch(request, ctx, startHandler)')
  })
})

describe('plain http', () => {
  // Google listed http:// copies of pages that answered 200.
  it.each([
    ['http://qaftr.com/', 'https://qaftr.com/'],
    ['http://qaftr.com/tools/vat-calculator?lang=en', 'https://qaftr.com/tools/vat-calculator?lang=en'],
    ['http://www.qaftr.com/guides', 'https://www.qaftr.com/guides'],
  ])('moves %s to https for good', async (from, to) => {
    const handle = vi.fn(async () => new Response('app'))
    const response = await handleFetch(new Request(from), context(), handle)
    expect(response.status).toBe(308)
    expect(response.headers.get('location')).toBe(to)
    expect(handle).not.toHaveBeenCalled()
  })

  it.each(['https://qaftr.com/', 'http://localhost:9000/', 'http://127.0.0.1:9000/', 'http://qaftr.com.example/'])(
    'leaves %s to the app',
    async (url) => {
      const response = await handleFetch(new Request(url), context(), async () => new Response('app'))
      expect(await response.text()).toBe('app')
    },
  )
})
