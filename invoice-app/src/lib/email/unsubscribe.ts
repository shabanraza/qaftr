/**
 * Signed unsubscribe links for reminder emails: HMAC-SHA256 of the user id with
 * BETTER_AUTH_SECRET, base64url. No login needed to unsubscribe, and a link only
 * works for the user it was made for. Payment reminders use the same links for a
 * customer, signed for that purpose only.
 */
type Purpose = 'unsubscribe' | 'stop-reminders'
const encoder = new TextEncoder()

async function hmac(id: string, secret: string, purpose: Purpose): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`${purpose}:${id}`)))
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function signUnsubscribe(id: string, secret: string, purpose: Purpose = 'unsubscribe'): Promise<string> {
  return toBase64Url(await hmac(id, secret, purpose))
}

export async function verifyUnsubscribe(id: string, sig: string, secret: string, purpose: Purpose = 'unsubscribe'): Promise<boolean> {
  if (!sig) return false
  const expected = await signUnsubscribe(id, secret, purpose)
  if (expected.length !== sig.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i)
  return diff === 0
}

export async function unsubscribeUrl(siteUrl: string, userId: string, secret: string): Promise<string> {
  const url = new URL('/api/email/unsubscribe', siteUrl)
  url.searchParams.set('u', userId)
  url.searchParams.set('s', await signUnsubscribe(userId, secret))
  return url.toString()
}

/** For a customer who gets payment reminders. */
export async function stopRemindersUrl(siteUrl: string, clientId: string, secret: string): Promise<string> {
  const url = new URL('/api/email/unsubscribe', siteUrl)
  url.searchParams.set('c', clientId)
  url.searchParams.set('s', await signUnsubscribe(clientId, secret, 'stop-reminders'))
  return url.toString()
}
