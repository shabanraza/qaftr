/**
 * Signed unsubscribe links for reminder emails: HMAC-SHA256 of the user id with
 * BETTER_AUTH_SECRET, base64url. No login needed to unsubscribe, and a link only
 * works for the user it was made for.
 */
const encoder = new TextEncoder()

async function hmac(userId: string, secret: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`unsubscribe:${userId}`)))
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function signUnsubscribe(userId: string, secret: string): Promise<string> {
  return toBase64Url(await hmac(userId, secret))
}

export async function verifyUnsubscribe(userId: string, sig: string, secret: string): Promise<boolean> {
  if (!sig) return false
  const expected = await signUnsubscribe(userId, secret)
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
