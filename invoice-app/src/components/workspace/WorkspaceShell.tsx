import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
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
import { getWorkspaceNav, workspaceSectionForPath, type WorkspaceNavPath } from './workspace-nav'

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
  const navigate = useNavigate()
  const isArabic = lang === 'ar'
  const dir = isArabic ? 'rtl' : 'ltr'
  const tooltipSide = isArabic ? 'left' : 'right'
  const active = workspaceSectionForPath(pathname)
  const trpc = useTRPC()
  const { data: firmClients } = useQuery(trpc.seat.clients.queryOptions())
  const nav = getWorkspaceNav(lang, { firm: Boolean(firmClients?.length) })
  const copy = isArabic
    ? { brand: 'قافتر', signOut: 'خروج', home: 'قافتر — الرئيسية', menu: 'القائمة' }
    : { brand: 'Qaftr', signOut: 'Sign out', home: 'Qaftr — Home', menu: 'Menu' }

  useEffect(() => {
    setHasMounted(true)
    // The sidebar component saves this cookie; the server does not read it.
    if (document.cookie.includes('sidebar_state=false')) setOpen(false)
  }, [])

  async function signOut() {
    // Leave first: the auth guard would otherwise ask them to sign straight back in.
    await navigate({ to: '/', search: isArabic ? {} : { lang: 'en' } })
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
          <SidebarHeader className="h-12 shrink-0 justify-center border-b border-sidebar-border group-data-[collapsible=icon]:items-center">
            <Brand lang={lang} label={copy.home} name={copy.brand} />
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
                          <NavLink to={item.to} lang={lang} aria-current={isActive ? 'page' : undefined}>
                            <Icon />
                            <span>{item.label}</span>
                          </NavLink>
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

      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-card">{children}</main>
    </SidebarProvider>
  )
}

/** Compact rows on a computer, taller ones for tapping in the phone drawer. */
const MENU_ITEM =
  'h-8 gap-2.5 text-[13px] font-medium !text-muted-foreground hover:!text-foreground max-lg:h-10 max-lg:text-sm'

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

function NavLink({
  to,
  lang,
  onClick,
  ...props
}: Omit<React.ComponentProps<'a'>, 'href'> & { to: WorkspaceNavPath; lang: MarketingLang }) {
  const { setOpenMobile } = useSidebar()
  return (
    <Link
      {...props}
      to={to}
      search={lang === 'en' ? { lang: 'en' as const } : {}}
      // Home's address is the start of every other one; only the exact page is current.
      activeOptions={{ exact: true }}
      onClick={(event) => {
        onClick?.(event)
        // Also when this page is already open, so the address does not change.
        setOpenMobile(false)
      }}
    />
  )
}

function CloseDrawerOnNavigate({ pathname }: { pathname: string }) {
  const { setOpenMobile } = useSidebar()
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile])
  return null
}

/** "New invoice" / "New quote", in the header of the lists and of each document. */
export function NewDocumentButton({ kind, lang }: { kind: 'invoice' | 'quote'; lang: MarketingLang }) {
  const label =
    kind === 'invoice' ? (lang === 'ar' ? 'فاتورة جديدة' : 'New invoice') : lang === 'ar' ? 'عرض سعر جديد' : 'New quote'
  return (
    <Button asChild size="sm" className="qaftr-btn-primary">
      <Link to={kind === 'invoice' ? '/workspace/new-invoice' : '/workspace/quotes/new'} search={lang === 'en' ? { lang: 'en' as const } : {}}>
        <Plus className="size-3.5" />
        {label}
      </Link>
    </Button>
  )
}

/** New invoice, quote or customer, from the home page header. */
export function NewMenu({ lang, className }: { lang: MarketingLang; className?: string }) {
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
          align="end"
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
            <Link to="/workspace/clients" search={search} hash="new">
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
  /** What the page holds: a count, a document number, or the page name. */
  title: string
  /** The list this page belongs to; shown as "Invoices / INV-007". */
  parent?: { to: WorkspaceNavPath; label: string }
  actions?: React.ReactNode
  children: React.ReactNode
}

/** A workspace page: no header, only a slim toolbar when it has actions. */
export function WorkspaceShell({ lang, title, parent, actions, children }: WorkspaceShellProps) {
  const heading = (
    <h1 className="min-w-0 truncate text-sm font-semibold text-foreground" aria-current={parent ? 'page' : undefined}>
      {title}
    </h1>
  )
  const toggle = lang === 'ar' ? 'إظهار القائمة أو إخفاؤها' : 'Show or hide the menu'
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Same height as the logo row, so the page starts level with the first menu item. */}
      <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-2 gap-y-2 border-b border-border px-3 py-1.5">
        <SidebarTrigger className="size-9 text-muted-foreground lg:size-7" aria-label={toggle} title={toggle} />
        {parent ? (
          <nav aria-label={lang === 'ar' ? 'مسار الصفحة' : 'Breadcrumb'} className="flex min-w-0 items-center gap-2 text-sm">
            <Link
              to={parent.to}
              search={lang === 'en' ? { lang: 'en' as const } : {}}
              className="shrink-0 !text-muted-foreground no-underline hover:!text-primary hover:!underline"
            >
              {parent.label}
            </Link>
            <span aria-hidden className="text-muted-foreground">
              /
            </span>
            {heading}
          </nav>
        ) : (
          heading
        )}
        {actions ? <div className="ms-auto flex flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
    </div>
  )
}
