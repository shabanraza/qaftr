import type { ReactNode, Ref } from 'react'
import { Link } from '@tanstack/react-router'
import type { MarketingLang } from '#/lib/marketing/lang'
import { cn } from '#/lib/utils'

/**
 * Layout pieces shared by every free tool, at the density of the workspace:
 * inputs and result side by side on desktop, flat 8px panels, tight gaps.
 */

/** Marketing pages force plain links, so a text link needs `!`. */
export const toolLink = 'font-medium !text-primary !underline underline-offset-4'

/** One option of a segmented choice (a Label around a hidden radio). */
export const choiceClass =
  'flex min-h-9 min-w-0 cursor-pointer items-center justify-center rounded-md border border-border bg-card px-2.5 py-1.5 text-center text-[0.8125rem] font-medium leading-tight transition-colors hover:border-primary/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent has-[[data-state=checked]]:text-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2'

export function ToolColumns({ children, stretch = false }: { children: ReactNode; /** Same height panels (short calculators). */ stretch?: boolean }) {
  return (
    <div className={cn('grid gap-6 lg:grid-cols-2', !stretch && 'lg:items-start')}>
      {children}
    </div>
  )
}

export function ToolPanel({
  title,
  hideTitle = false,
  tag,
  result = false,
  live,
  className,
  children,
}: {
  title: string
  hideTitle?: boolean
  tag?: ReactNode
  /** Marks the answer panel. */
  result?: boolean
  /** The headline answer or its empty hint: the only part read out when it changes. */
  live?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section
      data-tool-panel=""
      {...(result ? { 'data-tool-result': '' } : {})}
      className={cn('@container flex min-w-0 flex-col gap-4 rounded-md border border-border bg-card p-5 sm:p-6', className)}
    >
      <div className={cn('flex flex-wrap items-center justify-between gap-2', hideTitle && !tag && 'contents')}>
        <h2 className={hideTitle ? 'sr-only' : 'text-sm font-semibold text-foreground'}>{title}</h2>
        {tag}
      </div>
      {live === undefined ? null : (
        <div aria-live="polite" aria-atomic="true" className="flex flex-col has-data-[result-empty]:flex-1">
          {live}
        </div>
      )}
      {children}
    </section>
  )
}

/** The headline answer, for ToolPanel's `live` slot; the breakdown follows as children. */
export function ResultTotal({ label, children, testId, ltr }: { label: ReactNode; children: ReactNode; testId?: string; ltr?: boolean }) {
  return (
    <dl>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-border pb-2.5">
        <dt className="text-sm font-semibold text-foreground">{label}</dt>
        <dd
          data-testid={testId}
          dir={ltr ? 'ltr' : undefined}
          className="break-all text-2xl font-bold leading-9 tabular-nums text-primary"
        >
          {children}
        </dd>
      </div>
    </dl>
  )
}

export function ResultRow({
  label,
  children,
  testId,
  strong = false,
  ltr,
}: {
  label: ReactNode
  children: ReactNode
  testId?: string
  strong?: boolean
  ltr?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-sm">
      <dt className={strong ? 'font-medium text-foreground' : 'text-muted-foreground'}>{label}</dt>
      <dd
        data-testid={testId}
        dir={ltr ? 'ltr' : undefined}
        className={cn('whitespace-nowrap tabular-nums text-foreground', strong ? 'font-semibold' : 'font-medium')}
      >
        {children}
      </dd>
    </div>
  )
}

export function ResultEmpty({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <p data-result-empty="" data-testid={testId} className="flex min-h-24 flex-1 items-center justify-center text-center text-sm text-muted-foreground">
      {children}
    </p>
  )
}

/** Document tools: total and Download, always on screen on desktop. */
export function ToolActions({
  ref,
  title,
  total,
  rows = [],
  actions,
  children,
}: {
  ref?: Ref<HTMLElement>
  title: string
  total: { label: string; value: string; testId?: string; ltr?: boolean }
  rows?: Array<{ label: string; value: string; testId?: string; ltr?: boolean }>
  actions: ReactNode
  children?: ReactNode
}) {
  return (
    <section
      ref={ref}
      data-tool-result=""
      className="flex min-w-0 shrink-0 flex-col gap-4 rounded-md border border-border bg-card p-5"
    >
      <h2 className="sr-only">{title}</h2>
      <dl className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div aria-live="polite" aria-atomic="true" className="max-sm:basis-full">
          <dt className="text-xs font-medium text-muted-foreground">{total.label}</dt>
          <dd
            data-testid={total.testId}
            dir={total.ltr ? 'ltr' : undefined}
            className="break-all text-2xl font-bold leading-8 tabular-nums text-primary rtl:text-right"
          >
            {total.value}
          </dd>
        </div>
        {rows.map((row) => (
          <div key={row.label} className="pb-1 text-[0.8125rem]">
            <dt className="text-xs text-muted-foreground">{row.label}</dt>
            <dd data-testid={row.testId} dir={row.ltr ? 'ltr' : undefined} className="tabular-nums text-foreground rtl:text-right">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
      {children}
    </section>
  )
}

/** Form beside a sticky column: the actions stay put and the preview scrolls under them. */
export function DocumentColumns({ form, side, preview }: { form: ReactNode; side: ReactNode; preview: ReactNode }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="min-w-0">{form}</div>
      <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-18 lg:max-h-[calc(100dvh-5.5rem)]">
        {side}
        <div className="min-w-0 lg:min-h-40 lg:flex-1 lg:overflow-y-auto">{preview}</div>
      </div>
    </div>
  )
}

/** Flat form panel: one box, sections split by hairlines. */
export function ToolForm({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('@container min-w-0 divide-y divide-border rounded-md border border-border bg-card', className)}>
      {children}
    </div>
  )
}

const COLS = {
  1: '',
  2: '@lg:grid-cols-2',
  3: '@lg:grid-cols-3',
  4: '@lg:grid-cols-4',
} as const

/** A row of fields inside ToolForm. `pairs`: two short fields share a row on phones. */
export function FieldRow({ cols, pairs = false, children }: { cols: keyof typeof COLS; pairs?: boolean; children: ReactNode }) {
  return <div className={cn('grid items-start gap-x-4 gap-y-4', pairs && 'grid-cols-2', COLS[cols])}>{children}</div>
}

/** Blocking problems, focused when the user tries to download. */
export function ToolIssues({ ref, title, messages }: { ref: Ref<HTMLDivElement>; title: string; messages: string[] }) {
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="max-h-40 overflow-y-auto rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-[0.8125rem] text-destructive outline-none"
    >
      <p className="font-medium">{title}</p>
      <ul className="mt-1 list-disc ps-5">
        {messages.map((message, i) => (
          <li key={`${message}-${i}`}>{message}</li>
        ))}
      </ul>
    </div>
  )
}

/** Quiet line under the tool: the one note that matters and where to go next. */
export function ToolMore({
  lang,
  note,
  linksTitle,
  links = [],
  children,
}: {
  lang: MarketingLang
  note?: ReactNode
  linksTitle?: string
  links?: ReadonlyArray<{ to: string; label: string }>
  children?: ReactNode
}) {
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  return (
    <div className="mt-10 flex flex-col gap-4 text-sm leading-relaxed text-muted-foreground">
      {note ? <div className="max-w-[110ch]">{note}</div> : null}
      {links.length ? (
        <p className="flex flex-wrap gap-x-5 gap-y-1.5">
          {linksTitle ? <span className="font-medium text-foreground">{linksTitle}</span> : null}
          {links.map((link) => (
            <Link key={link.to} to={link.to as never} search={search as never} className={toolLink}>
              {link.label}
            </Link>
          ))}
        </p>
      ) : null}
      {children}
    </div>
  )
}

/** Under the payroll calculators: legal note, related tools and the free invoice link. */
export function EmployerToolMore({
  lang,
  copy,
}: {
  lang: MarketingLang
  copy: { cta: string; relatedTitle: string; related: ReadonlyArray<{ to: string; label: string }>; disclaimer: string }
}) {
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  return (
    <ToolMore lang={lang} note={copy.disclaimer} linksTitle={copy.relatedTitle} links={copy.related}>
      <Link to="/tools/fatora" search={search} hash="invoice-tool" className={cn(toolLink, 'self-start')}>
        {copy.cta}
      </Link>
    </ToolMore>
  )
}
