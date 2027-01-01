import { Link, createFileRoute } from '@tanstack/react-router'
import { ChevronRight, CreditCard } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTRPC } from '#/integrations/trpc/react'
import { WorkspaceShell } from '#/components/workspace/WorkspaceShell'
import { BusinessProfileForm } from '#/components/workspace/BusinessProfileForm'
import { ZatcaOnboardingCard } from '#/components/workspace/ZatcaOnboardingCard'
import { PaymentRemindersCard } from '#/components/workspace/PaymentRemindersCard'
import { authClient } from '#/lib/auth-client'
import { AccountantAccessCard } from '#/components/workspace/AccountantAccessCard'
import { getBillingCopy } from '#/lib/billing/copy'
import { FormSection } from '#/components/workspace/FormSection'
import { WorkspacePage } from '#/components/workspace/WorkspaceList'
import { WorkspaceError } from '#/components/workspace/WorkspaceState'
import { trackConnection } from '#/lib/zatca/track-zatca'
import { Skeleton } from '#/components/ui/skeleton'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'

export const Route = createFileRoute('/workspace/business')({
  validateSearch: marketingSearchSchema,
  loader: async ({ context }) => {
    if (typeof window === 'undefined') return
    void context.queryClient.prefetchQuery(context.trpc.business.get.queryOptions())
  },
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    return buildMarketingHead({
      title: lang === 'ar' ? 'ملف المنشأة — قافتر' : 'Business profile — Qaftr',
      description:
        lang === 'ar'
          ? 'بيانات منشأتك وعنوانها الوطني كما تتطلبها الفوترة الإلكترونية.'
          : 'Your business details and national address for e-invoicing.',
      path: '/workspace/business',
      lang,
    })
  },
  component: WorkspaceBusinessPage,
})

function WorkspaceBusinessPage() {
  const { lang: searchLang } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const businessQuery = useQuery(trpc.business.get.queryOptions())
  const { data: business, isLoading } = businessQuery
  const upsert = useMutation({
    ...trpc.business.upsert.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries(trpc.business.get.queryFilter())
      void queryClient.invalidateQueries(trpc.zatca.status.queryFilter())
    },
  })
  const { data: session } = authClient.useSession()
  const usageQuery = useQuery(trpc.billing.getUsage.queryOptions())
  const reminders = useMutation({
    ...trpc.business.setPaymentReminders.mutationOptions(),
    onSuccess: () => queryClient.invalidateQueries(trpc.business.get.queryFilter()),
  })
  const zatcaQuery = useQuery(trpc.zatca.status.queryOptions())
  const zatcaStatus = zatcaQuery.data
  const membersQuery = useQuery({ ...trpc.seat.members.queryOptions(), enabled: Boolean(business) })
  const members = membersQuery.data ?? []
  const [inviteLink, setInviteLink] = useState<string | null>(null)
  const invite = useMutation({
    ...trpc.seat.invite.mutationOptions(),
    onSuccess: ({ token }) => {
      const query = new URLSearchParams({ token, ...(lang === 'en' ? { lang: 'en' } : {}) })
      setInviteLink(`${window.location.origin}/accept-invite?${query.toString()}`)
      void queryClient.invalidateQueries(trpc.seat.members.queryFilter())
    },
  })
  const revoke = useMutation({
    ...trpc.seat.revoke.mutationOptions(),
    onSuccess: () => void queryClient.invalidateQueries(trpc.seat.members.queryFilter()),
  })
  const refreshZatca = () => void queryClient.invalidateQueries(trpc.zatca.status.queryFilter())
  const renew = useMutation({ ...trpc.zatca.renew.mutationOptions(), onSuccess: refreshZatca })
  const autoSend = useMutation({ ...trpc.zatca.setAutoSend.mutationOptions(), onSuccess: refreshZatca })
  const onboard = useMutation({
    ...trpc.zatca.onboard.mutationOptions(),
    onSuccess: refreshZatca,
  })
  const tracked = <T,>(mode: 'connect' | 'renew', run: () => Promise<T>) =>
    zatcaStatus?.env ? trackConnection(zatcaStatus.env, mode, run) : run()

  return (
    <WorkspaceShell
      lang={lang}
      active="business"
      title={lang === 'ar' ? 'الإعدادات' : 'Settings'}
    >
      {businessQuery.isError && business === undefined ? (
        // No form here: saving an empty one would overwrite the saved profile.
        <WorkspaceError lang={lang} onRetry={() => void businessQuery.refetch()} />
      ) : (
        <WorkspacePage>
        <div className="w-full max-w-4xl">
          <div className="border-b border-border pb-6">
            {isLoading ? (
              <div aria-busy="true" className="flex flex-col gap-4">
                <Skeleton className="h-14" />
                <Skeleton className="h-40" />
                <Skeleton className="h-40" />
              </div>
            ) : (
              <BusinessProfileForm
                key={business?.id ?? 'new'}
                lang={lang}
                initial={business ?? null}
                onSave={(values) =>
                  upsert.mutateAsync({
                    ...values,
                    nameAr: values.nameAr ?? '',
                    defaultLanguage: business?.defaultLanguage ?? lang,
                  })
                }
              />
            )}
          </div>
          {zatcaStatus ? (
            <ZatcaOnboardingCard
              lang={lang}
              status={zatcaStatus}
              onOnboard={(values) => tracked('connect', () => onboard.mutateAsync(values))}
              onRenew={(values) => tracked('renew', () => renew.mutateAsync(values))}
              onAutoSend={(on) => autoSend.mutateAsync({ on })}
            />
          ) : zatcaQuery.isError ? (
            <div className="border-b border-border">
              <WorkspaceError lang={lang} onRetry={() => void zatcaQuery.refetch()} />
            </div>
          ) : null}
          {business && usageQuery.data ? (
            <PaymentRemindersCard
              lang={lang}
              isPro={usageQuery.data.plan === 'pro'}
              on={business.paymentReminders}
              ownerEmail={session?.user.email ?? null}
              onChange={(on) => reminders.mutateAsync({ on })}
              onConfirmEmail={async () => {
                const { error } = await authClient.sendVerificationEmail({
                  email: session?.user.email ?? '',
                  callbackURL: `/workspace/business${lang === 'en' ? '?lang=en' : ''}`,
                })
                if (error) throw new Error('EMAIL_FAILED')
              }}
            />
          ) : null}
          <FormSection>
            <Link
              to="/workspace/billing"
              search={lang === 'en' ? { lang: 'en' as const } : {}}
              className="flex items-center justify-between gap-3 text-base font-semibold text-foreground no-underline hover:text-primary"
            >
              <span className="flex items-center gap-2">
                <CreditCard className="size-4 text-primary" aria-hidden />
                {getBillingCopy(lang).settingsLink}
              </span>
              <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
            </Link>
          </FormSection>
          {business ? (
            <AccountantAccessCard
              lang={lang}
              members={members}
              onRetry={membersQuery.isError && membersQuery.data === undefined ? () => void membersQuery.refetch() : undefined}
              inviteLink={inviteLink}
              creating={invite.isPending}
              error={invite.error?.message ?? revoke.error?.message ?? null}
              onInvite={(email) => invite.mutate({ email })}
              onRevoke={(id) => revoke.mutate({ id })}
              onDismissLink={() => setInviteLink(null)}
            />
          ) : null}
        </div>
        </WorkspacePage>
      )}
    </WorkspaceShell>
  )
}
