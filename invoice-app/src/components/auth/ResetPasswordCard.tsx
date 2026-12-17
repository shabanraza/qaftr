import { Link } from '@tanstack/react-router'
import { CircleCheck, KeyRound } from 'lucide-react'
import { useState } from 'react'
import { authClient } from '#/lib/auth-client'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { Spinner } from '#/components/ui/spinner'
import { langDir } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'

const MIN_PASSWORD = 8

const COPY = {
  ar: {
    title: 'تعيين كلمة مرور جديدة',
    intro: 'اختر كلمة مرور جديدة لحسابك في قافتر.',
    password: 'كلمة المرور الجديدة',
    tooShort: 'كلمة المرور يجب أن تكون ٨ أحرف على الأقل.',
    save: 'حفظ كلمة المرور',
    saving: 'جارٍ الحفظ…',
    doneTitle: 'تم تغيير كلمة المرور.',
    doneBody: 'سجّل الدخول بكلمة المرور الجديدة.',
    open: 'فتح فواتيري',
    expired: 'انتهت صلاحية هذا الرابط. اطلب رابطاً جديداً من نافذة تسجيل الدخول.',
    failed: 'تعذّر حفظ كلمة المرور. حاول مرة أخرى.',
  },
  en: {
    title: 'Set a new password',
    intro: 'Choose a new password for your Qaftr account.',
    password: 'New password',
    tooShort: 'Use at least 8 characters.',
    save: 'Save password',
    saving: 'Saving…',
    doneTitle: 'Your password is changed.',
    doneBody: 'Sign in with your new password.',
    open: 'Open my invoices',
    expired: 'This link has expired. Request a new one from the sign-in window.',
    failed: "We couldn't save your password. Try again.",
  },
} as const

type Props = { lang: MarketingLang; token: string | undefined }

/** /reset-password: the page the reset email links to. */
export function ResetPasswordCard({ lang, token }: Props) {
  const c = COPY[lang]
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'expired'>(token ? 'idle' : 'expired')
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < MIN_PASSWORD) {
      setError(c.tooShort)
      return
    }
    if (!token) return
    setStatus('saving')
    try {
      const result = await authClient.resetPassword({ newPassword: password, token })
      if (result.error) {
        if (result.error.code === 'INVALID_TOKEN') {
          setStatus('expired')
          return
        }
        setError(c.failed)
        setStatus('idle')
        return
      }
      setStatus('done')
    } catch {
      setError(c.failed)
      setStatus('idle')
    }
  }

  if (status === 'done') {
    return (
      <Card dir={langDir(lang)} lang={lang} className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CircleCheck className="size-5 text-primary" aria-hidden />
            {c.doneTitle}
          </CardTitle>
          <CardDescription>{c.doneBody}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="qaftr-btn-primary">
            <Link to="/workspace" search={search} className="no-underline">
              {c.open}
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card dir={langDir(lang)} lang={lang} className="mx-auto max-w-lg">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="size-5 text-primary" aria-hidden />
          {c.title}
        </CardTitle>
        <CardDescription className="leading-relaxed">{c.intro}</CardDescription>
      </CardHeader>
      <CardContent>
        {status === 'expired' ? (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{c.expired}</AlertDescription>
          </Alert>
        ) : (
          <form onSubmit={handleSubmit}>
            <FieldGroup className="gap-4">
              <Field>
                <FieldLabel htmlFor="reset-password" className="text-sm font-medium text-foreground">
                  {c.password}
                </FieldLabel>
                <Input
                  id="reset-password"
                  type="password"
                  required
                  minLength={MIN_PASSWORD}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  dir="ltr"
                />
              </Field>
              {error ? <FieldError>{error}</FieldError> : null}
              <Button type="submit" disabled={status === 'saving'} className="w-full" size="lg">
                {status === 'saving' ? <Spinner data-icon="inline-start" /> : null}
                {status === 'saving' ? c.saving : c.save}
              </Button>
            </FieldGroup>
          </form>
        )}
      </CardContent>
    </Card>
  )
}
