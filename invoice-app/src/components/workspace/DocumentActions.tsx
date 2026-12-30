import type { MarketingLang } from '#/lib/marketing/lang'
import { WorkspaceBar, WorkspacePage } from './WorkspaceList'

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
      <div className="flex-1">
        <WorkspacePage>{children}</WorkspacePage>
      </div>
      <WorkspaceBar
        role="group"
        aria-label={lang === 'ar' ? 'الإجراءات' : 'Actions'}
        className="flex flex-wrap items-center gap-2 sm:justify-end"
      >
        {actions}
      </WorkspaceBar>
    </div>
  )
}
