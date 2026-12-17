import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { ResetPasswordCard } from '#/components/auth/ResetPasswordCard'
import { MarketingLayout } from '#/components/marketing/MarketingLayout'
import { marketingSearchSchema, resolveLang } from '#/lib/marketing/lang'
import { buildMarketingHead } from '#/lib/marketing/seo'

const searchSchema = marketingSearchSchema.extend({
  token: z.string().max(500).optional().catch(undefined),
  // better-auth redirects here with ?error=INVALID_TOKEN for a bad or expired link.
  error: z.string().max(100).optional().catch(undefined),
})

export const Route = createFileRoute('/reset-password')({
  validateSearch: searchSchema,
  head: ({ match }) => {
    const lang = resolveLang(match.search)
    return buildMarketingHead({
      title: lang === 'ar' ? 'تعيين كلمة مرور جديدة — قافتر' : 'Set a new password — Qaftr',
      description: lang === 'ar' ? 'اختر كلمة مرور جديدة لحسابك.' : 'Choose a new password for your account.',
      path: '/reset-password',
      lang,
      noindex: true,
    })
  },
  component: ResetPasswordPage,
})

function ResetPasswordPage() {
  const { lang: searchLang, token, error } = Route.useSearch()
  const lang = resolveLang({ lang: searchLang })
  return (
    <MarketingLayout lang={lang}>
      <section className="mx-auto max-w-6xl px-5 py-16 md:px-8">
        <ResetPasswordCard lang={lang} token={error ? undefined : token} />
      </section>
    </MarketingLayout>
  )
}
