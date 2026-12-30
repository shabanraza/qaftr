import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { SampleDashboard, WhatsAppAction } from '#/components/marketing/SampleDashboard'
import { WhatsAppIcon } from '#/components/marketing/WhatsAppIcon'
import { sketchLine, sketchRing } from '#/components/marketing/sketch-line'
import { Badge } from '#/components/ui/badge'
import { getWorkspaceNav } from '#/components/workspace/workspace-nav'
import { getHomeContent } from '#/lib/marketing/home-content'
import type { FeatureId } from '#/lib/marketing/home-content'
import type { MarketingLang } from '#/lib/marketing/lang'
import { cn } from '#/lib/utils'
import { documentBadge } from '#/lib/workspace/money-totals'

/** Where each note sits on wide screens, and how its line runs. */
const PLACES: Record<FeatureId, { cell: string; bend: number; ring?: boolean }> = {
  quotes: { cell: 'xl:col-start-1 xl:row-start-1', bend: 0.24 },
  accountant: { cell: 'xl:col-start-1 xl:row-start-2', bend: -0.2 },
  payment: { cell: 'xl:col-start-1 xl:row-start-3', bend: 0.28 },
  overdue: { cell: 'xl:col-start-3 xl:row-start-1', bend: -0.2, ring: true },
  reminders: { cell: 'xl:col-start-3 xl:row-start-2 xl:row-span-2', bend: 0.26 },
  notes: { cell: 'xl:col-start-2 xl:row-start-4 xl:ms-80 xl:mt-4 xl:w-72', bend: 0.22, ring: true },
}

type Drawing = { id: string; path: string; head: string; ring?: string }

/**
 * The example dashboard with a note for each feature. Wide screens draw a
 * freehand line from the note to the real thing in the dashboard, measured on
 * the page so it holds in both languages. Narrower ones, with no room at the
 * sides, show a small copy of the thing next to each note.
 */
export function FeatureMap({ lang }: { lang: MarketingLang }) {
  const { list } = getHomeContent(lang).features
  const boxRef = useRef<HTMLDivElement>(null)
  const [drawings, setDrawings] = useState<Drawing[]>([])

  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box || typeof ResizeObserver === 'undefined') return
    const draw = () => setDrawings(measure(box))
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(box)
    box.querySelectorAll('[data-note], [data-point]').forEach((el) => observer.observe(el))
    // Text widths move once the web font replaces the fallback.
    void document.fonts?.ready.then(draw)
    return () => observer.disconnect()
  }, [lang])

  return (
    <div ref={boxRef} className="relative mt-8 grid gap-y-8 xl:grid-cols-[12rem_minmax(0,1fr)_12rem] xl:grid-rows-[1fr_1fr_1fr_auto] xl:gap-x-14 xl:gap-y-6">
      <SampleDashboard lang={lang} className="min-w-0 self-start xl:col-start-2 xl:row-span-3 xl:row-start-1" />
      <ul role="list" className="grid gap-x-10 gap-y-6 sm:grid-cols-2 xl:contents">
        {list.map((feature) => (
          <li
            key={feature.id}
            data-note={feature.id}
            className={cn('flex min-w-0 items-start gap-2 xl:block xl:self-center', PLACES[feature.id].cell)}
          >
            <div className="flex w-32 shrink-0 items-center justify-end gap-1.5 pt-0.5 xl:hidden" aria-hidden>
              <Thing id={feature.id} lang={lang} />
              <SmallArrow />
            </div>
            <div className="min-w-0">
              <h3 className="qaftr-h3">
                {feature.title}
                {feature.id === 'reminders' ? (
                  <>
                    {' '}
                    <WhatsAppIcon className="inline size-5 align-[-0.2em] text-primary" />
                    <span className="sr-only">{lang === 'ar' ? 'واتساب' : 'WhatsApp'}</span>
                  </>
                ) : null}
              </h3>
              <p className="text-sm text-muted-foreground">{feature.body}</p>
            </div>
          </li>
        ))}
      </ul>
      <svg
        className="pointer-events-none absolute inset-0 hidden size-full overflow-visible text-primary xl:block"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {drawings.map(({ id, path, head, ring }) => (
          <g key={id} data-line={id}>
            <path d={path} />
            <path d={head} />
            {ring ? <path d={ring} /> : null}
          </g>
        ))}
      </svg>
    </div>
  )
}

export function measure(box: HTMLElement): Drawing[] {
  const origin = box.getBoundingClientRect()
  const rtl = getComputedStyle(box).direction === 'rtl'
  return Object.entries(PLACES).flatMap(([id, { bend, ring }]) => {
    const noteBox = box.querySelector(`[data-note=${id}]`)?.getBoundingClientRect()
    const pointBox = box.querySelector(`[data-point=${id}]`)?.getBoundingClientRect()
    if (!noteBox?.width || !pointBox?.width) return []
    const at = (r: DOMRect) => ({ x: r.x - origin.x, y: r.y - origin.y, width: r.width, height: r.height })
    const note = at(noteBox)
    const point = at(pointBox)
    // Lines are laid out left to right, then mirrored for Arabic.
    const flip = (x: number) => (rtl ? origin.width - x : x)
    const start = (r: typeof note) => (rtl ? origin.width - r.x - r.width : r.x)
    const gap = ring ? 11 : 5

    let from: { x: number; y: number }
    let to: { x: number; y: number }
    if (id === 'notes') {
      from = { x: start(note) - 10, y: note.y + 14 }
      to = { x: start(point) + point.width / 2, y: point.y + point.height + gap }
    } else if (id === 'overdue') {
      from = { x: start(note) - 10, y: note.y + note.height / 2 }
      to = { x: start(point) + point.width * 0.85, y: point.y - gap }
    } else if (id === 'reminders') {
      from = { x: start(note) - 10, y: note.y + 14 }
      to = { x: start(point) + point.width + gap, y: point.y + point.height / 2 }
    } else {
      from = { x: start(note) + note.width + 6, y: note.y + 14 }
      to = { x: start(point) + gap, y: point.y + point.height / 2 }
    }
    const line = sketchLine({ x: flip(from.x), y: from.y }, { x: flip(to.x), y: to.y }, rtl ? -bend : bend)
    return [{ id, ...line, ring: ring ? sketchRing(point) : undefined }]
  })
}

/** A small copy of what the note is about, as it looks in the dashboard. */
function Thing({ id, lang }: { id: FeatureId; lang: MarketingLang }): ReactNode {
  if (id === 'reminders') return <WhatsAppAction />
  if (id === 'notes') return <bdi dir="ltr" className="text-sm font-medium text-primary">INV-014</bdi>
  if (id === 'overdue') {
    const badge = documentBadge({ status: 'overdue' }, lang)
    return <Badge variant="outline" className={cn('border', badge.tone)}>{badge.label}</Badge>
  }
  const section = { quotes: 'quotes', accountant: 'reports', payment: 'settings' }[id]
  const item = getWorkspaceNav(lang).find((nav) => nav.id === section)
  if (!item) return null
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-sm text-foreground">
      <item.icon className="size-4 shrink-0" />
      {item.label}
    </span>
  )
}

const SMALL_ARROW = sketchLine({ x: 30, y: 14 }, { x: 3, y: 9 }, 0.3)

function SmallArrow() {
  return (
    <svg
      viewBox="0 0 32 20"
      className="h-5 w-8 shrink-0 overflow-visible text-primary rtl:-scale-x-100"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={SMALL_ARROW.path} />
      <path d={SMALL_ARROW.head} />
    </svg>
  )
}
