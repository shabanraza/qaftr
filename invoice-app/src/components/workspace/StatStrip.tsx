import { cn } from '#/lib/utils'

export type Stat = {
  label: string
  value: string
  hint?: string
  icon?: React.ComponentType<{ className?: string }>
}

/** One flat row of figures: 2 columns on phones, one row on wide screens. */
export function StatStrip({ stats }: { stats: Stat[] }) {
  const three = stats.length === 3
  return (
    <section data-testid="stat-strip" className="overflow-hidden border-b border-border">
      <div className={cn('-me-px -mb-px grid grid-cols-2', three ? 'sm:grid-cols-3' : 'xl:grid-cols-4')}>
        {stats.map(({ label, value, hint, icon: Icon }) => (
          <div
            key={label}
            className={cn('flex min-w-0 items-start justify-between gap-4 border-e border-b border-border p-4 sm:p-5', three && 'max-sm:last:col-span-2')}
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted-foreground">{label}</p>
              <p className="mt-1 truncate text-lg font-semibold tabular-nums text-foreground sm:mt-2 sm:text-2xl">{value}</p>
              {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
            </div>
            {Icon ? (
              <span className="hidden size-9 shrink-0 items-center justify-center rounded-md bg-background text-primary ring-1 ring-border sm:flex">
                <Icon className="size-4" />
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  )
}
