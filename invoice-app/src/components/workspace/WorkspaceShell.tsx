import { Link, useRouterState } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui'
import { FileText, LogOut, Plus, ReceiptText, UserPlus } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTRPC } from '#/integrations/trpc/react'
import { authClient } from '#/lib/auth-client'
import { clearEditorDraft } from '#/lib/workspace/editor-draft'
import { clearCachedSession } from '#/lib/session-cache'
import type { MarketingLang } from '#/lib/marketing/lang'
import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'
import { getWorkspaceNav, workspaceSectionForPath } from './workspace-nav'

/**
 * The persistent workspace frame (sidebar + scrolling main area).
 * Rendered once by the `/workspace` layout route so it stays mounted while
 * the user moves between pages; pages render `WorkspaceShell` inside it.
 */
export function WorkspaceLayout({ lang, children }: { lang: MarketingLang; children: React.ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const isPending = useRouterState({ select: (state) => state.status === 'pending' })
  const [hasMounted, setHasMounted] = useState(false)
  const queryClient = useQueryClient()
  const isArabic = lang === 'ar'
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  const active = workspaceSectionForPath(pathname)
  const trpc = useTRPC()
  const { data: firmClients } = useQuery(trpc.seat.clients.queryOptions())
  const nav = getWorkspaceNav(lang, { firm: Boolean(firmClients?.length) })
  const copy = isArabic
    ? { brand: 'قافتر', signOut: 'خروج', home: 'قافتر — الرئيسية', menu: 'القائمة' }
    : { brand: 'Qaftr', signOut: 'Sign out', home: 'Qaftr — Home', menu: 'Menu' }

  useEffect(() => {
    setHasMounted(true)
  }, [])

  // On phones the menu scrolls sideways: keep the current page's tab in view.
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [active])

  async function signOut() {
    clearCachedSession(queryClient)
    await authClient.signOut()
    queryClient.clear()
    clearEditorDraft()
  }

  return (
    <div
      dir={isArabic ? 'rtl' : 'ltr'}
      lang={lang}
      className="qaftr-marketing qaftr-workspace relative flex h-screen flex-col overflow-hidden bg-background font-[family-name:var(--font-qaftr-body)] text-foreground"
    >
      {hasMounted && isPending ? (
        <div className="absolute inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-primary/20" aria-hidden>
          <div className="qaftr-loading-bar h-full w-full origin-left bg-primary" />
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:grid lg:grid-cols-[208px_1fr]">
        {/* Phones: logo, New and Sign out share one row above the menu. */}
        <aside className="flex shrink-0 flex-wrap items-center gap-x-2 border-b border-border bg-background/60 pt-2 lg:min-h-0 lg:flex-col lg:flex-nowrap lg:items-stretch lg:overflow-y-auto lg:border-b-0 lg:border-e lg:pt-0">
          <Link to="/" search={search} className="me-auto flex items-center gap-2 ps-4 no-underline lg:me-0 lg:px-6 lg:py-4" aria-label={copy.home}>
            <img src="/logo192.png" alt="" width={28} height={28} className="size-7 rounded-lg shadow-sm" aria-hidden />
            <span className="text-base font-bold tracking-tight text-primary">{copy.brand}</span>
          </Link>
          <div className="lg:px-3 lg:pb-2">
            <NewMenu lang={lang} />
          </div>
          <nav ref={navRef} aria-label={copy.menu} className="relative order-last flex w-full gap-1 overflow-x-auto px-3 py-2 lg:order-none lg:flex-col lg:overflow-visible">
            {nav.map((item) => {
              const Icon = item.icon
              const isActive = active === item.id
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  search={search}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'inline-flex h-9 shrink-0 items-center gap-2.5 rounded-md px-3 text-sm font-medium !text-muted-foreground no-underline transition-colors lg:w-full',
                    'hover:bg-accent hover:!text-foreground',
                    isActive && 'bg-accent !text-foreground [&_svg]:!text-primary',
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>
          <div className="pe-3 lg:mt-auto lg:border-t lg:border-border lg:p-3">
            <Button
              variant="ghost"
              size="sm"
              aria-label={copy.signOut}
              className="h-9 gap-2.5 text-muted-foreground lg:w-full lg:justify-start lg:px-3"
              onClick={() => void signOut()}
            >
              <LogOut className="size-4 rtl:rotate-180" />
              <span className="hidden sm:inline">{copy.signOut}</span>
            </Button>
          </div>
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-card">{children}</main>
      </div>
    </div>
  )
}

function NewMenu({ lang }: { lang: MarketingLang }) {
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  const copy =
    lang === 'ar'
      ? { label: 'جديد', invoice: 'فاتورة', quote: 'عرض سعر', customer: 'عميل' }
      : { label: 'New', invoice: 'Invoice', quote: 'Quote', customer: 'Customer' }
  const itemClass =
    'flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm !text-foreground no-underline outline-none data-[highlighted]:bg-accent'

  return (
    <DropdownMenuPrimitive.Root dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <DropdownMenuPrimitive.Trigger asChild>
        <Button size="sm" className="qaftr-btn-primary gap-1.5 lg:w-full">
          <Plus className="size-3.5" />
          {copy.label}
        </Button>
      </DropdownMenuPrimitive.Trigger>
      <DropdownMenuPrimitive.Portal>
        <DropdownMenuPrimitive.Content
          align="start"
          sideOffset={6}
          className="z-50 min-w-44 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"
        >
          <DropdownMenuPrimitive.Item asChild className={itemClass}>
            <Link to="/workspace/new-invoice" search={search}>
              <ReceiptText className="size-4 text-muted-foreground" />
              {copy.invoice}
            </Link>
          </DropdownMenuPrimitive.Item>
          <DropdownMenuPrimitive.Item asChild className={itemClass}>
            <Link to="/workspace/quotes/new" search={search}>
              <FileText className="size-4 text-muted-foreground" />
              {copy.quote}
            </Link>
          </DropdownMenuPrimitive.Item>
          <DropdownMenuPrimitive.Item asChild className={itemClass}>
            <Link to="/workspace/clients" search={search} hash="client-form">
              <UserPlus className="size-4 text-muted-foreground" />
              {copy.customer}
            </Link>
          </DropdownMenuPrimitive.Item>
        </DropdownMenuPrimitive.Content>
      </DropdownMenuPrimitive.Portal>
    </DropdownMenuPrimitive.Root>
  )
}

type WorkspaceShellProps = {
  lang: MarketingLang
  /** Kept for call-site compatibility; the active nav item comes from the URL. */
  active?: string
  /** The page name; screen readers only, since the menu already shows where you are. */
  title: string
  /** Show it when it is information, e.g. an invoice number. */
  showTitle?: boolean
  actions?: React.ReactNode
  children: React.ReactNode
}

/** A workspace page: no header, only a slim toolbar when it has actions. */
export function WorkspaceShell({ title, showTitle = false, actions, children }: WorkspaceShellProps) {
  const heading = <h1 className={showTitle ? 'text-base font-semibold text-foreground' : 'sr-only'}>{title}</h1>
  return (
    <>
      {actions ? (
        <div
          data-slot="page-toolbar"
          className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border px-5 py-2"
        >
          {heading}
          <div className="ms-auto flex flex-wrap items-center gap-2">{actions}</div>
        </div>
      ) : (
        heading
      )}
      {children}
    </>
  )
}
