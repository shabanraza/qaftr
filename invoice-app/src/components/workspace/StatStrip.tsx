import { cn } from '#/lib/utils'

export type Stat = {
  label: string
  value: string
  hint?: string
  icon?: React.ComponentType<{ className?: string }>
}

/**
 * One row of figures: 2 columns on phones, one row on wide screens. Flat by
 * default; `soft` gives each figure a tinted card, for the dashboard.
 */
export function StatStrip({ stats, soft = false }: { stats: Stat[]; soft?: boolean }) {
  const three = stats.length === 3
  return (
    <section data-testid="stat-strip" className={soft ? undefined : 'overflow-hidden border-b border-border'}>
      <div className={cn('grid grid-cols-2', soft ? 'gap-3 lg:gap-4' : '-me-px -mb-px', three ? 'sm:grid-cols-3' : 'xl:grid-cols-4')}>
        {stats.map(({ label, value, hint, icon: Icon }) => (
          <div
            key={label}
            className={cn(
              'flex min-w-0 items-start justify-between gap-4 p-4 sm:p-5',
              soft ? 'rounded-md bg-background' : 'border-e border-b border-border',
              three && 'max-sm:last:col-span-2',
            )}
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted-foreground">{label}</p>
              <p className="mt-1 truncate text-lg font-semibold tabular-nums text-foreground sm:mt-2 sm:text-2xl">{value}</p>
              {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
            </div>
            {Icon ? (
              <span className="hidden shrink-0 text-muted-foreground sm:block">
                <Icon className="size-4" />
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  )
}
