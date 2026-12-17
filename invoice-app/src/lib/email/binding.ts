/** The Cloudflare Email Sending binding (`EMAIL` in wrangler.jsonc), or null. Server-only. */
export interface EmailBinding {
  send(message: {
    from: { email: string; name: string }
    replyTo: string
    to: string
    subject: string
    html: string
    text: string
    headers?: Record<string, string>
  }): Promise<unknown>
}

export async function envEmailBinding(): Promise<EmailBinding | null> {
  try {
    const { env } = await import('cloudflare:workers')
    return ((env as Record<string, unknown>).EMAIL as EmailBinding | undefined) ?? null
  } catch {
    return null
  }
}
