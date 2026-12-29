import { Link, useRouterState } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui'
import { FilePenLine, LogOut, Plus, ReceiptText, UserPlus } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTRPC } from '#/integrations/trpc/react'
import { authClient } from '#/lib/auth-client'
import { clearEditorDraft } from '#/lib/workspace/editor-draft'
import { clearCachedSession } from '#/lib/session-cache'
import type { MarketingLang } from '#/lib/marketing/lang'
import { Button } from '#/components/ui/button'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '#/components/ui/sidebar'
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
  const [open, setOpen] = useState(true)
  const queryClient = useQueryClient()
  const isArabic = lang === 'ar'
  const dir = isArabic ? 'rtl' : 'ltr'
  const tooltipSide = isArabic ? 'left' : 'right'
  const search = lang === 'en' ? { lang: 'en' as const } : {}
  const active = workspaceSectionForPath(pathname)
  const trpc = useTRPC()
  const { data: firmClients } = useQuery(trpc.seat.clients.queryOptions())
  const nav = getWorkspaceNav(lang, { firm: Boolean(firmClients?.length) })
  const copy = isArabic
    ? { brand: 'قافتر', signOut: 'خروج', home: 'قافتر — الرئيسية', menu: 'القائمة', toggle: 'إظهار القائمة أو إخفاؤها' }
    : { brand: 'Qaftr', signOut: 'Sign out', home: 'Qaftr — Home', menu: 'Menu', toggle: 'Show or hide the menu' }

  useEffect(() => {
    setHasMounted(true)
    // The sidebar component saves this cookie; the server does not read it.
    if (document.cookie.includes('sidebar_state=false')) setOpen(false)
  }, [])

  async function signOut() {
    clearCachedSession(queryClient)
    await authClient.signOut()
    queryClient.clear()
    clearEditorDraft()
  }

  return (
    <SidebarProvider
      open={open}
      onOpenChange={setOpen}
      dir={dir}
      lang={lang}
      className="qaftr-marketing qaftr-workspace relative h-svh min-h-0 flex-col overflow-hidden bg-background font-[family-name:var(--font-qaftr-body)] text-foreground md:flex-row"
    >
      {hasMounted && isPending ? (
        <div className="absolute inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-primary/20" aria-hidden>
          <div className="qaftr-loading-bar h-full w-full origin-left bg-primary" />
        </div>
      ) : null}

      <CloseDrawerOnNavigate pathname={pathname} />
      <Sidebar
        side={isArabic ? 'right' : 'left'}
        collapsible="icon"
        mobileTitle={copy.menu}
        dir={dir}
        lang={lang}
        className="qaftr-marketing font-[family-name:var(--font-qaftr-body)]"
      >
        <aside className="flex min-h-0 flex-1 flex-col">
          <SidebarHeader>
            <div className="flex items-center justify-between gap-1 group-data-[collapsible=icon]:flex-col">
              <Brand lang={lang} label={copy.home} name={copy.brand} />
              <SidebarTrigger className="size-8 text-muted-foreground lg:size-7" aria-label={copy.toggle} title={copy.toggle} />
            </div>
            <NewMenu lang={lang} className="w-full group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:[&>span]:sr-only" />
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup className="pt-0">
              <nav aria-label={copy.menu}>
                <SidebarMenu className="gap-0.5">
                  {nav.map((item) => {
                    const Icon = item.icon
                    const isActive = active === item.id
                    return (
                      <SidebarMenuItem key={item.id}>
                        <SidebarMenuButton
                          asChild
                          size="sm"
                          isActive={isActive}
                          tooltip={{ children: item.label, side: tooltipSide }}
                          className={cn(MENU_ITEM, isActive && '!text-foreground [&>svg]:text-primary')}
                        >
                          <Link to={item.to} search={search} aria-current={isActive ? 'page' : undefined}>
                            <Icon />
                            <span>{item.label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </nav>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter className="border-t border-sidebar-border">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  size="sm"
                  tooltip={{ children: copy.signOut, side: tooltipSide }}
                  className={MENU_ITEM}
                  onClick={() => void signOut()}
                >
                  <LogOut className="rtl:rotate-180" />
                  <span>{copy.signOut}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </aside>
      </Sidebar>

      {/* Phones have no room for a sidebar: one slim row opens it as a drawer. */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 md:hidden">
        <SidebarTrigger className="size-10" aria-label={copy.toggle} />
        <Brand lang={lang} label={copy.home} name={copy.brand} />
        <NewMenu lang={lang} className="ms-auto" />
      </div>

      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-card">{children}</main>
    </SidebarProvider>
  )
}

/** Compact rows on a computer, taller ones for tapping in the phone drawer. */
const MENU_ITEM =
  'h-8 gap-2.5 text-[13px] font-medium !text-muted-foreground hover:!text-foreground max-md:h-10 max-md:text-sm'

function Brand({ lang, label, name }: { lang: MarketingLang; label: string; name: string }) {
  return (
    <Link
      to="/"
      search={lang === 'en' ? { lang: 'en' as const } : {}}
      className="flex items-center gap-2 px-1 group-data-[collapsible=icon]:px-0"
      aria-label={label}
    >
      <img src="/logo192.png" alt="" width={24} height={24} className="size-6 shrink-0 rounded-md" aria-hidden />
      <span className="text-sm font-bold tracking-tight text-primary group-data-[collapsible=icon]:hidden">{name}</span>
    </Link>
  )
}

function CloseDrawerOnNavigate({ pathname }: { pathname: string }) {
  const { setOpenMobile } = useSidebar()
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile])
  return null
}

function NewMenu({ lang, className }: { lang: MarketingLang; className?: string }) {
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
        <Button size="sm" className={cn('qaftr-btn-primary gap-1.5', className)}>
          <Plus className="size-3.5" />
          <span>{copy.label}</span>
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
              <FilePenLine className="size-4 text-muted-foreground" />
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
