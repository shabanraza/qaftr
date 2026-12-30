import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { authClient } from '#/lib/auth-client'
import type { MarketingLang } from '#/lib/marketing/lang'
import { AuthGateDialog } from '#/components/instant-invoice/AuthGateDialog'

/**
 * Sign-in dialog for visitors sent here from a private page (lib/auth-guard).
 * Opens that page once they are signed in; closing it leaves them on the home page.
 */
export function SignInPrompt({ lang, target }: { lang: MarketingLang; target: string }) {
  const navigate = useNavigate()
  const { data, isPending } = authClient.useSession()
  const signedIn = Boolean(data?.user)
  const isEnglish = lang === 'en'
  // Returning to the tab checks the session again; closing for that would empty the form.
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    if (!isPending) setChecked(true)
  }, [isPending])

  useEffect(() => {
    if (signedIn) void navigate({ to: target, search: isEnglish ? { lang: 'en' } : {}, replace: true })
  }, [signedIn, navigate, target, isEnglish])

  return (
    <AuthGateDialog
      lang={lang}
      open={checked && !signedIn}
      onClose={() => void navigate({ to: '/', search: isEnglish ? { lang: 'en' } : {}, replace: true })}
      // The dialog refreshes the session first; the effect above then opens the page.
      onSuccess={() => {}}
      initialMode="signin"
      context="general"
    />
  )
}
