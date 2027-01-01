import { useQuery } from '@tanstack/react-query'
import { useTRPC } from '#/integrations/trpc/react'

/** For an invoice not saved yet. A saved one says so itself (`hideBranding` in invoices.get). */
export function useHideBranding(signedIn = true): boolean {
  const trpc = useTRPC()
  const usage = useQuery(trpc.billing.getUsage.queryOptions(undefined, { enabled: signedIn }))
  return usage.data?.plan === 'pro'
}
