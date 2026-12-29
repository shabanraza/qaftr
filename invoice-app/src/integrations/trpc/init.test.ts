// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { fetchRequestHandler } from '@trpc/server/adapters/fetch'

vi.mock('#/lib/auth', () => ({ auth: { api: { getSession: async () => null } } }))
const { createTRPCContext, createTRPCRouter, protectedProcedure, publicProcedure } = await import('./init')

const router = createTRPCRouter({
  private: protectedProcedure.query(() => 'ok'),
  broken: publicProcedure.query(() => {
    throw new Error('Failed query: select secret')
  }),
})

async function call(path: string, method = 'GET') {
  const req = new Request(`https://qaftr.test/api/trpc/${path}`, { method, headers: { 'content-type': 'application/json' } })
  const res = await fetchRequestHandler({ req, router, endpoint: '/api/trpc', createContext: () => createTRPCContext(req) })
  return { status: res.status, body: await res.text() }
}

describe('API errors sent to the browser', () => {
  it.each([
    ['private', 'GET', 401],
    ['broken', 'GET', 500],
    ['missing', 'GET', 404],
    ['private', 'POST', 405],
  ])('%s (%s) keeps its status but shows no code details', async (path, method, status) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await call(path, method)
    expect(res.status).toBe(status)
    expect(res.body).not.toMatch(/stack|\.ts:|\.js:|secret/)
  })
})
