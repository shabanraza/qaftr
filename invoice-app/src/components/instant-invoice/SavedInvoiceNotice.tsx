import { Link } from '@tanstack/react-router'
import { CircleCheck } from 'lucide-react'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import type { MarketingLang } from '#/lib/marketing/lang'

const COPY = {
  ar: {
    body: 'تم حفظ الفاتورة. بياناتك التجارية محفوظة، فالفاتورة القادمة أسرع.',
    next: 'إنشاء الفاتورة التالية',
    workspace: 'فتح مساحة العمل',
  },
  en: {
    body: 'Invoice saved. Your business details are kept, so the next one is quicker.',
    next: 'Create next invoice',
    workspace: 'Open workspace',
  },
} as const

/** Shown on /invoices/$id right after the instant invoice tool saves (`?saved=1`). */
export function SavedInvoiceNotice({ lang }: { lang: MarketingLang }) {
  const c = COPY[lang]
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  return (
    <Alert role="status" className="mt-6">
      <CircleCheck className="text-primary" aria-hidden />
      <AlertDescription className="flex flex-col gap-3">
        <p className="text-foreground">{c.body}</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" className="qaftr-btn-primary">
            <Link to="/workspace/new-invoice" search={search} className="no-underline" data-cta="saved_next_invoice">
              {c.next}
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/workspace" search={search} className="no-underline" data-cta="saved_open_workspace">
              {c.workspace}
            </Link>
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  )
}
