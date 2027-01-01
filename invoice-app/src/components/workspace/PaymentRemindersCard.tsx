import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Checkbox } from '#/components/ui/checkbox'
import { Field, FieldError, FieldLabel } from '#/components/ui/field'
import { getBillingCopy } from '#/lib/billing/copy'
import type { MarketingLang } from '#/lib/marketing/lang'
import { FormSection } from './FormSection'

const TEXT = {
  ar: {
    title: 'تذكيرات الدفع',
    about: 'رسالة في يوم الاستحقاق، وأخرى بعده بسبعة أيام، إلى العملاء الذين لهم بريد إلكتروني. تتوقف حين تعلّم الفاتورة مدفوعة.',
    label: 'ذكّر العملاء بالبريد عند استحقاق الفاتورة',
    replies: (email: string) => `تصل ردود العملاء إلى ${email}`,
    pro: 'متاحة في برو.',
    errors: {
      EMAIL_NOT_VERIFIED: 'أكّد بريدك الإلكتروني أولاً من الرسالة التي أرسلناها عند التسجيل، فردود العملاء تصل إليه.',
      generic: 'تعذّر الحفظ. حاول مرة أخرى.',
    },
  },
  en: {
    title: 'Payment reminders',
    about: 'One email on the due date and one 7 days later, to customers who have an email address. They stop when you mark the invoice as paid.',
    label: 'Email customers when an invoice is due',
    replies: (email: string) => `Customers’ replies go to ${email}`,
    pro: 'Available on Pro.',
    errors: {
      EMAIL_NOT_VERIFIED: 'Confirm your email first, from the message we sent when you signed up. Customers’ replies go to it.',
      generic: 'Could not save. Please try again.',
    },
  },
}

/** Settings: the switch for payment reminders, or the way to Pro. */
export function PaymentRemindersCard({
  lang,
  isPro,
  on,
  ownerEmail,
  onChange,
}: {
  lang: MarketingLang
  isPro: boolean
  on: boolean
  ownerEmail: string | null
  onChange: (on: boolean) => Promise<unknown>
}) {
  const c = TEXT[lang]
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function change(next: boolean) {
    setBusy(true)
    setError(null)
    try {
      await onChange(next)
    } catch (e) {
      setError(e instanceof Error && e.message === 'EMAIL_NOT_VERIFIED' ? c.errors.EMAIL_NOT_VERIFIED : c.errors.generic)
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormSection title={c.title} description={c.about}>
      {isPro ? (
        <div className="flex flex-col gap-1.5">
          <Field orientation="horizontal">
            <Checkbox id="payment-reminders" checked={on} disabled={busy} onCheckedChange={(v) => void change(v === true)} />
            <FieldLabel htmlFor="payment-reminders">{c.label}</FieldLabel>
          </Field>
          {ownerEmail ? <p className="text-sm text-muted-foreground">{c.replies(ownerEmail)}</p> : null}
          {error ? <FieldError>{error}</FieldError> : null}
        </div>
      ) : (
        <p className="text-sm">
          {c.pro}{' '}
          <Link to="/workspace/billing" search={lang === 'en' ? { lang: 'en' as const } : {}} className="font-medium text-primary underline underline-offset-4">
            {getBillingCopy(lang).upgradeLink}
          </Link>
        </p>
      )}
    </FormSection>
  )
}
