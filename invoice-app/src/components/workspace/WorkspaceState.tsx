import { Button } from '#/components/ui/button'
import type { MarketingLang } from '#/lib/marketing/lang'

/** Nothing to show yet: one short line and, when there is one, the next step. */
export function WorkspaceEmpty({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-5 py-16 text-center">
      <p className="text-sm font-medium text-foreground">{text}</p>
      {children}
    </div>
  )
}

/** The data could not be loaded (`onRetry`), or the record does not exist (`children`: a way back). */
export function WorkspaceError({
  lang,
  text,
  onRetry,
  children,
}: {
  lang: MarketingLang
  text?: string
  onRetry?: () => void
  children?: React.ReactNode
}) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-5 py-16 text-center">
      <p className="text-sm font-medium text-foreground">
        {text ?? (lang === 'ar' ? 'تعذر تحميل البيانات.' : "Couldn't load this page.")}
      </p>
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {lang === 'ar' ? 'حاول مرة أخرى' : 'Try again'}
        </Button>
      ) : null}
      {children}
    </div>
  )
}
