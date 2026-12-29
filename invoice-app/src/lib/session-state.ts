import { useEffect, useSyncExternalStore } from 'react'
import { authClient } from '#/lib/auth-client'

const HINT_KEY = 'qaftr:signed-in'
const KNOWN_USER_CLASS = 'qaftr-known-user'

/**
 * Runs in <head>, before first paint: on a device that was signed in, the
 * class hides [data-signed-out] buttons (styles.css) that the server HTML
 * always contains, until React swaps in the signed-in ones.
 */
export const KNOWN_USER_SCRIPT = `try{localStorage.getItem('${HINT_KEY}')==='1'&&document.documentElement.classList.add('${KNOWN_USER_CLASS}')}catch(e){}`

const noSubscribe = () => () => {}

function readHint(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === '1'
  } catch {
    return false
  }
}

function writeHint(signedIn: boolean) {
  document.documentElement.classList.toggle(KNOWN_USER_CLASS, signedIn)
  try {
    if (signedIn) localStorage.setItem(HINT_KEY, '1')
    else localStorage.removeItem(HINT_KEY)
  } catch {
    // Private mode: the hint is only cosmetic.
  }
}

/**
 * Whether to show signed-in or signed-out buttons. The session check takes a
 * second or two on the live site, so while it runs this uses what the last
 * check on this device said. Display only: never use it to allow access.
 */
export function useSignedIn(): boolean {
  const { data, isPending, error } = authClient.useSession()
  const hint = useSyncExternalStore(noSubscribe, readHint, () => false)
  const known = Boolean(data?.user)

  useEffect(() => {
    if (isPending) return
    if (error) document.documentElement.classList.remove(KNOWN_USER_CLASS)
    else writeHint(known)
  }, [known, isPending, error])

  return known || (isPending && hint)
}

type SessionAtom = {
  get: () => { data: { user?: unknown } | null; refetch: () => Promise<void> }
}

/**
 * Call after a successful login: resolves once every useSession() on the page
 * has the user, retrying if a check fails. False if it never arrives.
 */
export async function refreshSession(retryDelayMs = 500): Promise<boolean> {
  const session = authClient.$store.atoms.session as unknown as SessionAtom
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt))
    await session.get().refetch()
    if (session.get().data?.user) return true
  }
  return false
}
