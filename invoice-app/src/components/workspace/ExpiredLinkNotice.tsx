import { useState } from 'react'
import { authClient } from '#/lib/auth-client'
import type { MarketingLang } from '#/lib/marketing/lang'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import { Spinner } from '#/components/ui/spinner'

/** Shown when an email confirmation link was expired or broken, with a way to get a new one. */
export function ExpiredLinkNotice({ lang }: { lang: MarketingLang }) {
  const { data: session } = authClient.useSession()
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')
  const copy =
    lang === 'ar'
      ? {
          title: 'رابط التأكيد لم يعد صالحاً.',
          send: 'أرسل رابطاً جديداً',
          sent: 'تم الإرسال. راجع بريدك.',
          failed: 'تعذر الإرسال. حاول مرة أخرى.',
        }
      : {
          title: 'That confirmation link no longer works.',
          send: 'Send a new link',
          sent: 'Sent. Check your inbox.',
          failed: "Couldn't send it. Try again.",
        }

  const email = session?.user.email
  if (!email) return null

  async function send(to: string) {
    setState('sending')
    try {
      const { error } = await authClient.sendVerificationEmail({
        email: to,
        callbackURL: lang === 'en' ? '/workspace?lang=en' : '/workspace',
      })
      setState(error ? 'failed' : 'sent')
    } catch {
      setState('failed')
    }
  }

  return (
    <div className="border-b border-border p-5">
      <Alert role="status">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-foreground">{state === 'sent' ? copy.sent : copy.title}</span>
          {state === 'sent' ? null : (
            <Button type="button" size="sm" variant="outline" disabled={state === 'sending'} onClick={() => void send(email)}>
              {state === 'sending' ? <Spinner className="size-4" /> : null}
              {copy.send}
            </Button>
          )}
          {state === 'failed' ? (
            <span role="alert" className="w-full text-destructive">
              {copy.failed}
            </span>
          ) : null}
        </AlertDescription>
      </Alert>
    </div>
  )
}
