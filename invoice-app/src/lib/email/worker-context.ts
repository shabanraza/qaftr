/** The Worker's waitUntil (`cloudflare:workers`), or {} outside a Worker. */
export async function workerContext(): Promise<{ waitUntil?: (promise: Promise<unknown>) => void }> {
  const mod = (await import('cloudflare:workers')) as { waitUntil?: (promise: Promise<unknown>) => void }
  return { waitUntil: mod.waitUntil }
}
