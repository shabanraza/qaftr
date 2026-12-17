/**
 * What the Worker does around TanStack Start's request handler (src/server.ts).
 */
interface RequestContext {
  waitUntil(promise: Promise<unknown>): void
}

/** The server routes under src/routes/api. Add new ones here. */
const API_ROUTES = /^\/api\/(auth|trpc|email\/unsubscribe|webhooks\/(polar|revenuecat))(\/|$)/i

/** Production hosts only, so local and preview servers keep plain http. */
const HTTPS_HOSTS = new Set(['qaftr.com', 'www.qaftr.com'])

export function isUnknownApiPath(pathname: string): boolean {
  return /^\/api(\/|$)/i.test(pathname) && !API_ROUTES.test(pathname)
}

export function handleFetch(
  request: Request,
  ctx: RequestContext,
  handle: (request: Request) => Response | Promise<Response>,
): Promise<Response> {
  const url = new URL(request.url)
  // Pages answered over http too, and Google listed them as duplicates.
  if (url.protocol === 'http:' && HTTPS_HOSTS.has(url.hostname)) {
    url.protocol = 'https:'
    return Promise.resolve(Response.redirect(url.href, 308))
  }
  // TanStack Start renders these as pages, and answers 500 to a client that
  // does not accept HTML, as scanners probing /api/graphql do not.
  if (isUnknownApiPath(url.pathname)) {
    return Promise.resolve(Response.json({ error: 'Not found' }, { status: 404 }))
  }
  const response = Promise.resolve(handle(request))
  // TanStack Start shares pending loads (server entries, asset manifest, lazy
  // route components) between requests. Workers cancels a request whose visitor
  // leaves, and its pending promises then never settle, so every later page in
  // that isolate hangs or fails. waitUntil lets the work finish.
  // https://github.com/TanStack/router/issues/8951
  ctx.waitUntil(
    response.then(
      () => undefined,
      () => undefined,
    ),
  )
  return response
}
