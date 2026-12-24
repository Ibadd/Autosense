import { cloneElement, isValidElement, Suspense, useState } from 'react'
import { NavLink, useLocation, useOutlet } from 'react-router'
import { AnimatePresence, m } from 'motion/react'
import {
  Activity,
  Car,
  Download,
  Gauge,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Wrench,
  X,
} from 'lucide-react'
import { ThemeRevealToggle } from '@/components/corbel/ThemeRevealToggle'
import { PageLoader } from '@/components/layout/PageLoader'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { useAuth } from '@/features/auth/useAuth'
import { useLanguage } from '@/features/preferences/useLanguage'
import { useTheme } from '@/features/preferences/useTheme'
import { PwaStatusBanners } from '@/features/pwa/PwaStatusBanners'
import { SyncQueueStatus } from '@/features/pwa/SyncQueueStatus'
import { usePwa } from '@/features/pwa/usePwa'
import { ReminderBell } from '@/features/reminders/ReminderBell'
import { useActiveVehicle } from '@/features/vehicles/useActiveVehicle'
import { env } from '@/lib/env'
import { formatVehicleTitle } from '@/lib/format'
import { cn } from '@/lib/utils'

interface NavListProps {
  onNavigate?: () => void
  layoutGroupId?: string
}

function NavList({ onNavigate, layoutGroupId }: NavListProps) {
  const { t } = useLanguage()

  const navItems = [
    { to: '/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { to: '/garage', label: t.nav.garage, icon: Car },
    { to: '/maintenance', label: t.nav.maintenance, icon: Wrench },
    { to: '/expenses', label: t.nav.expenses, icon: Receipt },
    { to: '/insights', label: t.nav.insights, icon: Activity },
    { to: '/settings', label: t.nav.settings, icon: Settings },
  ] as const

  return (
    <nav aria-label="Primary" className="flex flex-col gap-1 px-3 py-4">
      {navItems.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'relative flex items-center gap-3 rounded-full px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
              isActive
                ? 'text-[var(--cb-on-pill)]'
                : 'text-sidebar-foreground hover:bg-[var(--cb-well)] hover:text-foreground',
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <m.span
                  layoutId={layoutGroupId}
                  aria-hidden="true"
                  className="absolute inset-0 -z-[1] rounded-full bg-[var(--cb-pill)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }}
                />
              ) : null}
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

function MobileBottomDock() {
  const { t } = useLanguage()

  const dockItems = [
    { to: '/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { to: '/garage', label: t.nav.garage, icon: Car },
    { to: '/maintenance', label: t.nav.maintenance, icon: Wrench },
    { to: '/expenses', label: t.nav.expenses, icon: Receipt },
    { to: '/settings', label: t.nav.settings, icon: Settings },
  ] as const

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-3 lg:hidden"
      style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
    >
      <nav
        aria-label="Mobile navigation"
        className="cb-dock pointer-events-auto grid w-full max-w-[356px] grid-cols-5 items-center gap-0.5 rounded-full p-1.5"
      >
        {dockItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            aria-label={label}
            className="cb-dock-btn px-1 py-1 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span className="mt-0.5 max-w-full truncate leading-none">{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

function scrollPageToTop() {
  if (typeof window === 'undefined' || typeof window.scrollTo !== 'function') return
  try {
    window.scrollTo({ top: 0, behavior: 'auto' })
  } catch {
    // Ignore in environments without scrollTo support (e.g. jsdom)
  }
}

function AnimatedOutlet() {
  const location = useLocation()
  const outlet = useOutlet()

  return (
    <AnimatePresence mode="wait" initial={false} onExitComplete={scrollPageToTop}>
      <m.div
        key={location.pathname}
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8, transition: { duration: 0.18 } }}
      >
        <Suspense fallback={<PageLoader />}>
          {isValidElement(outlet) ? cloneElement(outlet) : outlet}
        </Suspense>
      </m.div>
    </AnimatePresence>
  )
}

export function AppShell() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { user, signOut } = useAuth()
  const { vehicles, activeVehicle, setActiveVehicleId } = useActiveVehicle()
  const { resolvedTheme, setTheme } = useTheme()
  const { language, toggleLanguage, t } = useLanguage()
  const { canInstall, promptInstall } = usePwa()

  return (
    <div className="relative min-h-screen overflow-x-clip bg-background text-foreground lg:flex">
      {/* Subtle Corbel ambient mesh */}
      <div className="cb-mesh" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      {/* Desktop sidebar — AutoSense sidebar layout polished with Corbel surface */}
      <aside className="relative z-10 hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:p-3">
        <div className="cb-pane flex h-full flex-col overflow-hidden">
          <div className="flex h-16 items-center gap-2.5 px-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--cb-pill)] text-[var(--cb-on-pill)]">
              <Gauge className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex flex-col">
              <span className="truncate text-sm font-semibold tracking-tight">{env.appName}</span>
              <span className="truncate text-[11px] text-muted-foreground">
                {t.common.companion}
              </span>
            </div>
          </div>
          <Separator className="bg-[var(--cb-line)]" />
          <div className="flex-1 overflow-y-auto">
            <NavList layoutGroupId="desktop-sidebar-pill" />
          </div>
          <Separator className="bg-[var(--cb-line)]" />
          <div className="space-y-2 p-4">
            <SyncQueueStatus variant="sidebar" />
            {canInstall ? (
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-start"
                onClick={() => void promptInstall()}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {t.pwa.installBtn}
              </Button>
            ) : null}
            <p className="truncate text-xs text-muted-foreground" title={user?.email ?? undefined}>
              {user?.email ?? t.common.signedIn}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() => void signOut()}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              {t.common.signOut}
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <button
            type="button"
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
            aria-label={t.common.closeNav}
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="cb-float relative z-10 flex w-72 max-w-[85vw] flex-col rounded-r-[22px]">
            <div className="flex h-16 items-center justify-between px-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--cb-pill)] text-[var(--cb-on-pill)]">
                  <Gauge className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="text-sm font-semibold tracking-tight">{env.appName}</span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t.common.closeNav}
                onClick={() => setMobileMenuOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <Separator className="bg-[var(--cb-line)]" />
            <div className="flex-1 overflow-y-auto">
              <NavList onNavigate={() => setMobileMenuOpen(false)} />
            </div>
            <Separator className="bg-[var(--cb-line)]" />
            <div className="space-y-2 p-4">
              <SyncQueueStatus variant="sidebar" />
              {canInstall ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => {
                    setMobileMenuOpen(false)
                    void promptInstall()
                  }}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.pwa.installBtn}
                </Button>
              ) : null}
              <p className="truncate text-xs text-muted-foreground">
                {user?.email ?? t.common.signedIn}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => {
                  setMobileMenuOpen(false)
                  void signOut()
                }}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                {t.common.signOut}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Main content area */}
      <div className="relative z-10 flex min-h-screen min-w-0 flex-1 flex-col">
        <div className="pointer-events-none sticky top-0 z-30 bg-transparent lg:pt-3 lg:pr-3 lg:pl-0">
          <header className="cb-topbar pointer-events-auto flex h-14 items-center justify-between gap-2 border-b border-[var(--cb-line)] bg-[var(--cb-glass-2)] px-3 backdrop-blur-md sm:h-16 sm:gap-3 sm:px-5 lg:h-16 lg:rounded-[22px] lg:border-b-0 lg:px-6">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0 lg:hidden"
                aria-label={t.common.openNav}
                onClick={() => setMobileMenuOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </Button>
              <span className="truncate text-sm font-semibold tracking-tight lg:hidden">
                {env.appName}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <Car className="hidden h-4 w-4 text-muted-foreground sm:block" aria-hidden="true" />
              {vehicles.length > 0 ? (
                <Select
                  aria-label={t.common.activeVehicle}
                  className="h-8 w-28 rounded-full px-3 text-xs sm:w-52 sm:text-sm"
                  value={activeVehicle?.id ?? ''}
                  onChange={(event) => setActiveVehicleId(event.target.value || null)}
                >
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {formatVehicleTitle(vehicle)}
                    </option>
                  ))}
                </Select>
              ) : (
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  {t.common.noActiveVehicle}
                </span>
              )}

              <ReminderBell />

              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2.5 text-xs"
                aria-label={t.common.switchLanguage}
                title={t.common.switchLanguage}
                onClick={toggleLanguage}
              >
                <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{language === 'en' ? 'EN' : 'ID'}</span>
              </Button>

              <ThemeRevealToggle
                theme={resolvedTheme}
                onThemeChange={setTheme}
                switchToLightLabel={t.common.switchToLight}
                switchToDarkLabel={t.common.switchToDark}
              />
            </div>
          </header>
        </div>

        <PwaStatusBanners />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 sm:px-6 sm:pt-6 lg:px-8 lg:pt-6 lg:pb-8">
          <AnimatedOutlet />
        </main>

        <MobileBottomDock />
      </div>
    </div>
  )
}
