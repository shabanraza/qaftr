import { Link, useRouter, useRouterState } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authClient } from '#/lib/auth-client'
import { clearEditorDraft } from '#/lib/workspace/editor-draft'
import { useSignedIn } from '#/lib/session-state'
import { langDir, regionFromPath } from '#/lib/marketing/lang'
import { toArabicIndic } from '#/lib/sa/format'
import type { MarketingLang } from '#/lib/marketing/lang'
import { t } from '#/lib/marketing/i18n'
import { SUPPORT_EMAIL } from '#/lib/marketing/constants'
import { cn } from '#/lib/utils'
import { AuthGateDialog } from '#/components/instant-invoice/AuthGateDialog'
import { Button } from '#/components/ui/button'
import { MarketingLanguageToggle } from '#/components/marketing/MarketingLanguageToggle'
import { MarketingMobileMenu } from '#/components/marketing/MarketingMobileMenu'
import {
  RegionLinks,
  RegionPicker,
  RegionSuggestionBanner,
} from '#/components/marketing/RegionSwitcher'
import { getMarketingNavItems } from '#/components/marketing/marketing-nav'
import { getFooterColumns } from '#/lib/marketing/home-content'
import { DeadlineStrip } from '#/components/marketing/DeadlineStrip'
import { CookieSettingsLink } from '#/components/analytics/CookieSettingsLink'

type MarketingLayoutProps = {
  lang: MarketingLang
  children: React.ReactNode
  /** Show the region's deadline strip under the header. */
  deadline?: boolean
  /** The page ends in a full-width band: no gap above the footer. */
  flushFooter?: boolean
}

export function MarketingLayout({ lang, children, deadline = false, flushFooter = false }: MarketingLayoutProps) {
  const dir = langDir(lang)
  const copy = t(lang)
  const signedIn = useSignedIn()
  const router = useRouter()
  const homeSearch = lang === 'en' ? { lang: 'en' as const } : {}
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup')
  const navItems = getMarketingNavItems(lang)
  const region = regionFromPath(
    useRouterState({ select: (state) => state.location.pathname }),
  )
  const openAuth = (mode: 'signup' | 'signin') => {
    setAuthMode(mode)
    setAuthOpen(true)
  }
  const signOut = () => {
    // Same as the workspace: the next person on this device must not see
    // the previous account's cached invoices.
    const context = router.options.context as { queryClient?: QueryClient } | undefined
    void authClient.signOut().then(() => {
      context?.queryClient?.clear()
      clearEditorDraft()
    })
  }

  return (
    <div
      dir={dir}
      lang={lang}
      className="qaftr-marketing min-h-screen bg-background font-[family-name:var(--font-qaftr-body)] text-foreground"
    >
      <RegionSuggestionBanner lang={lang} />

      <header className="sticky top-0 z-30 border-b border-border bg-card">
        <div className="qaftr-wrap flex h-14 items-center justify-between gap-4">
          <Link
            to="/"
            search={lang === 'en' ? { lang: 'en' } : {}}
            className="group flex shrink-0 items-center gap-2 no-underline"
            aria-label={lang === 'ar' ? 'قافتر — الرئيسية' : 'Qaftr — Home'}
          >
            <img
              src="/logo192.png"
              alt=""
              width={32}
              height={32}
              className="size-8 rounded-md"
              aria-hidden
            />
            <span className="text-lg font-bold text-primary">
              {lang === 'ar' ? 'قافتر' : 'Qaftr'}
            </span>
          </Link>

          <nav
            aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Main navigation'}
            className="hidden items-center gap-6 text-sm font-medium text-muted-foreground lg:flex xl:gap-8"
          >
            {navItems.map((item) => (
              <Link
                key={`${item.to}#${item.hash ?? ''}`}
                to={item.to}
                search={homeSearch}
                hash={item.hash}
                className="qaftr-nav-link whitespace-nowrap no-underline hover:!text-primary"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {signedIn ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="hidden lg:inline-flex"
                  asChild
                >
                  <Link
                    to="/workspace"
                    search={homeSearch}
                    className="no-underline"
                  >
                    {lang === 'ar' ? 'لوحة التحكم' : 'Dashboard'}
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="hidden lg:inline-flex"
                  onClick={signOut}
                >
                  {lang === 'ar' ? 'خروج' : 'Sign out'}
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="hidden lg:inline-flex"
                  data-signed-out
                  onClick={() => openAuth('signin')}
                >
                  {lang === 'ar' ? 'تسجيل الدخول' : 'Sign in'}
                </Button>
                <Button
                  size="sm"
                  className="qaftr-btn-primary hidden lg:inline-flex"
                  data-signed-out
                  onClick={() => openAuth('signup')}
                >
                  {lang === 'ar' ? 'إنشاء حساب' : 'Create account'}
                </Button>
              </>
            )}
            <RegionPicker lang={lang} className="hidden sm:inline-flex" />
            <MarketingLanguageToggle lang={lang} />
            <MarketingMobileMenu
              lang={lang}
              items={navItems}
              signedIn={signedIn}
              onSignIn={() => openAuth('signin')}
              onSignUp={() => openAuth('signup')}
              onSignOut={signOut}
            />
          </div>
        </div>
      </header>

      {deadline ? <DeadlineStrip lang={lang} region={region} /> : null}

      <main className="relative">{children}</main>

      {!signedIn ? (
        <AuthGateDialog
          lang={lang}
          open={authOpen}
          onClose={() => setAuthOpen(false)}
          onSuccess={() => setAuthOpen(false)}
          initialMode={authMode}
          context="general"
        />
      ) : null}

      <footer className={cn('border-t border-border bg-card', flushFooter ? null : 'mt-16')}>
        <div className="qaftr-wrap grid gap-x-10 gap-y-9 py-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,3fr)]">
          <div>
            <p className="text-lg font-bold text-primary">{lang === 'ar' ? 'قافتر' : 'Qaftr'}</p>
            <p className="mt-1 max-w-72 text-sm text-muted-foreground">
              {region === 'ae' ? copy.footer.taglineAe : copy.footer.tagline}
            </p>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="mt-3 inline-block text-sm font-medium !text-primary hover:!underline"
              dir="ltr"
            >
              {SUPPORT_EMAIL}
            </a>
            <RegionLinks lang={lang} className="mt-4 flex" linkClassName="text-muted-foreground" />
          </div>
          {region === 'sa' ? (
            <nav
              aria-label={lang === 'ar' ? 'روابط الموقع' : 'Site links'}
              className="grid gap-8 sm:grid-cols-3"
            >
              {getFooterColumns(lang).map((col) => (
                <div key={col.title}>
                  <p className="mb-3 text-sm font-semibold text-foreground">{col.title}</p>
                  <ul className="flex flex-col gap-2 text-sm">
                    {col.links.map((link) => (
                      <li key={link.href}>
                        <Link
                          to={link.href as '/tools'}
                          search={homeSearch}
                          className="text-muted-foreground hover:!text-primary"
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          ) : null}
        </div>
        <div className="border-t border-border">
          <div className="qaftr-wrap flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-4 text-sm text-muted-foreground">
            <span>
              © {region === 'sa' && lang === 'ar' ? toArabicIndic(String(new Date().getFullYear())) : new Date().getFullYear()}{' '}
              {lang === 'ar' ? 'قافتر' : 'Qaftr'}. {copy.footer.rights}
            </span>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {(
                [
                  ['/ae', lang === 'ar' ? 'الإمارات' : 'UAE'],
                  ['/privacy', copy.footer.privacy],
                  ['/terms', copy.footer.terms],
                  ['/refund', copy.footer.refund],
                  ['/support', copy.footer.support],
                ] as const
              ).map(([to, label]) => (
                <Link key={to} to={to} search={homeSearch} className="hover:!text-primary">
                  {label}
                </Link>
              ))}
              <CookieSettingsLink lang={lang} />
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
