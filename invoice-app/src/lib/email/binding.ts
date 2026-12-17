/** The Cloudflare Email Sending binding (`EMAIL` in wrangler.jsonc), or null. Server-only. */
export interface EmailBinding {
  send: (message: {
    from: { email: string; name: string }
    replyTo: string
    to: string
    subject: string
    html: string
    text: string
    headers?: Record<string, string>
  }) => Promise<unknown>
}

export async function envEmailBinding(): Promise<EmailBinding | null> {
  try {
    const { env } = await import('cloudflare:workers')
    return ((env).EMAIL as EmailBinding | undefined) ?? null
  } catch {
    return null
  }
}

/** The Worker's waitUntil (`cloudflare:workers`), or {} outside a Worker. */
export async function workerContext(): Promise<{ waitUntil?: (promise: Promise<unknown>) => void }> {
  const mod = (await import('cloudflare:workers')) as { waitUntil?: (promise: Promise<unknown>) => void }
  return { waitUntil: mod.waitUntil }
}
