import type { CSSProperties, ReactNode } from 'react'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

/**
 * Line items as one compact table where the form is wide enough, and as
 * stacked rows on a phone. Shared by the invoice and document tools.
 */
export function LineTable({
  id,
  title,
  columns,
  addLabel,
  onAdd,
  error,
  children,
}: {
  id?: string
  title: string
  columns: ReadonlyArray<{ label: string; width: string }>
  addLabel: string
  /** Undefined hides the button (line limit reached). */
  onAdd?: () => void
  error?: ReactNode
  children: ReactNode
}) {
  const template = [...columns.map((c) => c.width), '1.75rem'].join(' ')
  return (
    <section id={id} className="flex min-w-0 flex-col gap-2 px-4 py-2.5" style={{ '--line-cols': template } as CSSProperties}>
      <h3 className="text-[0.8125rem] font-semibold text-foreground">{title}</h3>
      <div className="rounded-md border border-border">
        <div
          aria-hidden
          className="hidden gap-2 rounded-t-md border-b border-border bg-muted/50 px-2 py-1.5 text-xs font-medium text-muted-foreground @xl:grid @xl:[grid-template-columns:var(--line-cols)]"
        >
          {columns.map((c) => (
            <span key={c.label} className="min-w-0 self-end leading-tight">
              {c.label}
            </span>
          ))}
        </div>
        <div className="divide-y divide-border">{children}</div>
      </div>
      {error}
      {onAdd ? (
        <Button type="button" variant="outline" size="sm" className="self-start" onClick={onAdd}>
          <PlusIcon data-icon="inline-start" aria-hidden />
          {addLabel}
        </Button>
      ) : null}
    </section>
  )
}

export function LineRow({
  label,
  removeLabel,
  onRemove,
  children,
}: {
  label: string
  removeLabel: string
  /** Undefined on the only line. */
  onRemove?: () => void
  children: ReactNode
}) {
  return (
    <fieldset
      data-removable={onRemove ? '' : undefined}
      className="group/line relative grid min-w-0 grid-cols-2 items-start gap-2 p-3 @xl:px-2 @xl:py-1.5 @xl:[grid-template-columns:var(--line-cols)]"
    >
      <legend className="sr-only">{label}</legend>
      {children}
      {onRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute end-2 top-7.5 size-10 text-muted-foreground hover:text-destructive @xl:static @xl:mt-0.5 @xl:size-7"
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <Trash2Icon aria-hidden />
        </Button>
      ) : null}
    </fieldset>
  )
}

/** One field of a line. Its label shows on phones; on desktop the table header does the job. */
export function LineCell({
  id,
  label,
  wide = false,
  children,
}: {
  id: string
  label: string
  /** Takes the full row on phones. */
  wide?: boolean
  children: ReactNode
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1 self-end @xl:self-start', wide && 'col-span-2 group-data-[removable]/line:me-11 @xl:col-span-1 @xl:me-0!')}>
      <label htmlFor={id} className="text-xs text-muted-foreground @xl:sr-only">
        {label}
      </label>
      {children}
    </div>
  )
}
