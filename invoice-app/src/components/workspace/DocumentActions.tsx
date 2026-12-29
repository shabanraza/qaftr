import type { MarketingLang } from '#/lib/marketing/lang'

/** A saved document with its actions in the same bottom bar as New invoice. */
export function DocumentPage({
  lang,
  actions,
  children,
}: {
  lang: MarketingLang
  actions: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1">{children}</div>
      <div
        role="group"
        aria-label={lang === 'ar' ? 'الإجراءات' : 'Actions'}
        className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t border-border bg-card p-3 sm:justify-end lg:px-5"
      >
        {actions}
      </div>
    </div>
  )
}
