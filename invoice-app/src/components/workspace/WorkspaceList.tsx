import { Search } from 'lucide-react'
import { Input } from '#/components/ui/input'
import { Skeleton } from '#/components/ui/skeleton'
import type { MarketingLang } from '#/lib/marketing/lang'
import { formatQty } from '#/lib/workspace/document-display'
import { cn } from '#/lib/utils'

/** The bar at the bottom of a form or a saved document, in line with the page above it. */
export function WorkspaceBar({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('sticky bottom-0 z-10 border-t border-border bg-card px-4 py-3 sm:px-6 lg:px-8', className)} {...props} />
}

/** The space around the content of every workspace page. */
export function WorkspacePage({ children }: { children: React.ReactNode }) {
  return (
    <div data-testid="workspace-page" className="flex flex-col gap-4 p-4 sm:p-6 lg:px-8">
      {children}
    </div>
  )
}

/** A page of cards and a table while its data loads. */
export function ListLoading({ cards = 4 }: { cards?: 3 | 4 }) {
  return (
    <WorkspacePage>
      <div aria-busy="true" className={cn('grid grid-cols-2 gap-3 lg:gap-4', cards === 3 ? 'sm:grid-cols-3' : 'xl:grid-cols-4')}>
        {Array.from({ length: cards }, (_, i) => (
          <Skeleton key={i} className={cn('h-24 rounded-md', cards === 3 && 'max-sm:last:col-span-2')} />
        ))}
      </div>
      <Skeleton className="h-12 w-full rounded-md" />
      <Skeleton className="h-12 w-full rounded-md" />
      <Skeleton className="h-12 w-full rounded-md" />
    </WorkspacePage>
  )
}

/** The one table look: thin lines, no fill, and text that starts and ends in line with the cards above. */
export function ListTable({ head, children }: { head: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-sm [&_:is(td,th):first-child]:ps-0 [&_:is(td,th):last-child]:pe-0">
        <thead className="border-y border-border text-xs font-medium text-muted-foreground">
          <tr>{head}</tr>
        </thead>
        <tbody className="divide-y divide-border border-b border-border">{children}</tbody>
      </table>
    </div>
  )
}

export type StatusOption = { id: string; label: string; count: number }

/** The row above a list: status filters with counts, and search. */
export function ListToolbar({
  lang,
  search,
  onSearch,
  statuses,
  status,
  onStatus,
}: {
  lang: MarketingLang
  search: string
  onSearch: (value: string) => void
  statuses?: StatusOption[]
  status?: string
  onStatus?: (id: string) => void
}) {
  const label = lang === 'ar' ? 'بحث' : 'Search'
  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-center">
      {statuses ? (
        <div className="relative -mx-1 flex gap-1 overflow-x-auto px-1">
          {statuses.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={status === option.id}
              onClick={() => onStatus?.(option.id)}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:h-7',
                status === option.id && 'bg-accent text-foreground',
              )}
            >
              {option.label} <span className="font-normal tabular-nums">{formatQty(option.count, lang)}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="relative md:ms-auto md:w-64">
        <Search className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" aria-label={label} placeholder={label} value={search} onChange={(e) => onSearch(e.target.value)} className="ps-8" />
      </div>
    </div>
  )
}

/** A table row that opens its record. Keyboard users have the link in the first cell. */
export function ClickableRow({ onOpen, children }: { onOpen: () => void; children: React.ReactNode }) {
  return (
    <tr
      className="cursor-pointer hover:bg-background/50"
      onClick={(event) => {
        // Pop-ups opened from a row are outside the table but still bubble here in React.
        if (!event.currentTarget.contains(event.target as Node)) return
        if ((event.target as HTMLElement).closest('a, button, input')) return
        if (window.getSelection()?.toString()) return
        onOpen()
      }}
    >
      {children}
    </tr>
  )
}

export function noMatches(lang: MarketingLang): string {
  return lang === 'ar' ? 'لا توجد نتائج مطابقة.' : 'No matches.'
}
