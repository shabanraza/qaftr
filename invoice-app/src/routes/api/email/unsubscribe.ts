import { createFileRoute } from '@tanstack/react-router'
import { markUnsubscribed } from '#/lib/email/nudge-db'
import { stopClientReminders } from '#/lib/email/payment-reminders-db'
import { handleUnsubscribe } from '#/lib/email/unsubscribe-handler'

/** One-click unsubscribe from reminder emails (src/lib/email/unsubscribe-handler.ts). */
function handle(request: Request): Promise<Response> | Response {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret) return new Response('Not configured', { status: 500 })
  return handleUnsubscribe(request, { secret, now: new Date(), markUnsubscribed, stopClientReminders })
}

export const Route = createFileRoute('/api/email/unsubscribe')({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
    },
  },
})
