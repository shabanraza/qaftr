import type { Dispatch, SetStateAction } from 'react'
import type { PartyIssue } from '@zatca/shared'
import { Field, FieldGroup, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import type { MarketingLang } from '#/lib/marketing/lang'
import type { ClientForm } from '#/lib/workspace/client-form'
import { digitChars, phoneChars } from '#/lib/workspace/number-input'
import { getPartyCopy } from '#/lib/zatca/party-copy'
import { ClientB2bDetails, CLIENT_B2B_KEYS } from './ClientB2bDetails'

/** Wording shared by the Customers page and the pop-up in the invoice editor. */
export const CLIENT_FORM_COPY = {
  ar: {
    name: 'الاسم',
    vat: 'الرقم الضريبي',
    email: 'البريد',
    phone: 'الجوال',
    create: 'إضافة عميل',
    createTitle: 'إضافة عميل جديد',
    createHint: 'احفظ بيانات العميل لاستخدامها في الفواتير وعروض الأسعار.',
    editTitle: 'تعديل العميل',
    editHint: 'التعديلات تظهر في الفواتير الجديدة فقط؛ الفواتير الصادرة لا تتغير.',
    saveChanges: 'حفظ التعديلات',
    cancel: 'إلغاء',
    saving: 'جاري الحفظ...',
    namePlaceholder: 'اسم العميل أو الشركة',
    vatPlaceholder: '300000000000003',
    emailPlaceholder: 'client@example.com',
    phonePlaceholder: '+966 5x xxx xxxx',
    vatRule: '١٥ رقماً تبدأ وتنتهي بـ ٣',
    errors: {
      requiredName: 'أدخل اسم العميل.',
      invalidEmail: 'أدخل بريداً صحيحاً أو اتركه فارغاً.',
      invalidPhone: 'أدخل رقم جوال صحيحاً أو اتركه فارغاً.',
      checkFields: 'راجع الحقول المحددة.',
      saveFailed: 'تعذر حفظ العميل.',
    },
  },
  en: {
    name: 'Name',
    vat: 'VAT number',
    email: 'Email',
    phone: 'Phone',
    create: 'Add customer',
    createTitle: 'Add a new customer',
    createHint: 'Save customer details for invoices and quotes.',
    editTitle: 'Edit customer',
    editHint: 'Changes apply to new invoices only; issued invoices stay as they are.',
    saveChanges: 'Save changes',
    cancel: 'Cancel',
    saving: 'Saving...',
    namePlaceholder: 'Customer or company name',
    vatPlaceholder: '300000000000003',
    emailPlaceholder: 'client@example.com',
    phonePlaceholder: '+966 5x xxx xxxx',
    vatRule: '15 digits, starting and ending with 3',
    errors: {
      requiredName: 'Enter a customer name.',
      invalidEmail: 'Enter a valid email or leave it blank.',
      invalidPhone: 'Enter a valid phone number or leave it blank.',
      checkFields: 'Check the highlighted fields.',
      saveFailed: 'Could not save the customer.',
    },
  },
}

type Props = {
  lang: MarketingLang
  form: ClientForm
  setForm: Dispatch<SetStateAction<ClientForm>>
  issues: PartyIssue[]
  setIssues: Dispatch<SetStateAction<PartyIssue[]>>
  /** Changes when another customer is opened, so the address part opens or closes afresh. */
  detailsKey?: string
  /** Show the address and ID part from the start, e.g. when editing. */
  detailsOpen?: boolean
}

export function ClientFormFields({ lang, form, setForm, issues, setIssues, detailsKey, detailsOpen }: Props) {
  const copy = CLIENT_FORM_COPY[lang]
  const vatIssue = issues.find((i) => i.field === 'vatNumber')
  const saudi = ['', 'SA'].includes((form.b2b.country ?? '').trim().toUpperCase())
  const setField = (key: 'name' | 'vatNumber' | 'email' | 'phone', value: string) => {
    setForm((f) => ({ ...f, [key]: value }))
    setIssues((list) => list.filter((i) => i.field !== key))
  }

  return (
    <>
      <FieldGroup className="grid gap-4 md:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="client-name">{copy.name}</FieldLabel>
          <Input
            id="client-name"
            value={form.name}
            placeholder={copy.namePlaceholder}
            onChange={(e) => setField('name', e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="client-vat">{copy.vat}</FieldLabel>
          <Input
            id="client-vat"
            dir="ltr"
            value={form.vatNumber}
            placeholder={copy.vatPlaceholder}
            aria-invalid={vatIssue ? true : undefined}
            inputMode={saudi ? 'numeric' : undefined}
            onChange={(e) => {
              const value = e.target.value
              setField('vatNumber', value)
              // Letters are marked at once, not removed: VAT numbers outside Saudi Arabia have them.
              if (saudi && digitChars(value) !== value.replace(/[\s-]/g, '')) {
                setIssues((list) => [...list, { field: 'vatNumber', code: 'INVALID_VAT' }])
              }
            }}
          />
          {vatIssue ? (
            <p className="text-sm text-destructive">
              {vatIssue.code === 'VAT_OR_ID_REQUIRED' ? getPartyCopy(lang).issues.VAT_OR_ID_REQUIRED : copy.vatRule}
            </p>
          ) : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="client-email">{copy.email}</FieldLabel>
          <Input
            id="client-email"
            type="email"
            dir="ltr"
            value={form.email}
            placeholder={copy.emailPlaceholder}
            onChange={(e) => setField('email', e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="client-phone">{copy.phone}</FieldLabel>
          <Input
            id="client-phone"
            dir="ltr"
            value={form.phone}
            placeholder={copy.phonePlaceholder}
            inputMode="tel"
            onChange={(e) => setField('phone', phoneChars(e.target.value))}
          />
        </Field>
      </FieldGroup>
      <ClientB2bDetails
        key={detailsKey}
        lang={lang}
        values={form.b2b}
        defaultOpen={detailsOpen}
        issues={issues.filter((i) => CLIENT_B2B_KEYS.includes(i.field as never))}
        onChange={(key, value) => {
          setForm((f) => ({ ...f, b2b: { ...f.b2b, [key]: value } }))
          // The VAT number rule depends on the country.
          setIssues((list) => list.filter((i) => i.field !== key && !(key === 'country' && i.field === 'vatNumber')))
        }}
      />
    </>
  )
}
