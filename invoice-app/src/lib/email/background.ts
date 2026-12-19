/**
 * better-auth `advanced.backgroundTasks.handler` (src/lib/auth.ts): emails are
 * sent after the response, through the Worker's waitUntil, so a reset request
 * for a known address answers as fast as one for an unknown address.
 */
import { workerContext } from './worker-context'

type ContextLoader = () => Promise<{ waitUntil?: (promise: Promise<unknown>) => void }>

export async function runInBackground(work: Promise<unknown>, load: ContextLoader = workerContext): Promise<void> {
  // The work handles its own errors (auth-hooks.ts); this only stops an
  // unhandled rejection if it does not.
  work.catch(() => undefined)
  try {
    const { waitUntil } = await load()
    waitUntil?.(work)
  } catch {
    // Outside a Worker (tests, node): the promise still runs on its own.
  }
}
