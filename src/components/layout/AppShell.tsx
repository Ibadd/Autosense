import { Suspense, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import {
  Activity,
  Car,
  Download,
  Gauge,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Receipt,
  Settings,
  Sun,
  Wrench,
  X,
} from 'lucide-react'
import { PageLoader } from '@/components/layout/PageLoader'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { useAuth } from '@/features/auth/useAuth'
import { useLanguage } from '@/features/preferences/useLanguage'
import { useTheme } from '@/features/preferences/useTheme'
import { PwaStatusBanners } from '@/features/pwa/PwaStatusBanners'
import { usePwa } from '@/features/pwa/usePwa'
import { ReminderBell } from '@/features/reminders/ReminderBell'
import { useActiveVehicle } from '@/features/vehicles/useActiveVehicle'
import { env } from '@/lib/env'
import { formatVehicleTitle } from '@/lib/format'
import { cn } from '@/lib/utils'

interface NavListProps {
  onNavigate?: () => void
}

function NavList({ onNavigate }: NavListProps) {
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
              'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
              isActive
                ? 'bg-primary text-primary-foreground'
                : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
            )
          }
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

export function AppShell() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { user, signOut } = useAuth()
  const { vehicles, activeVehicle, setActiveVehicleId } = useActiveVehicle()
  const { resolvedTheme, toggleTheme } = useTheme()
  const { language, toggleLanguage, t } = useLanguage()
  const { canInstall, promptInstall } = usePwa()

  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-sidebar-border lg:bg-sidebar">
        <div className="flex h-16 items-center gap-2.5 px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Gauge className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-semibold tracking-tight">{env.appName}</span>
            <span className="text-xs text-muted-foreground">{t.common.companion}</span>
          </div>
        </div>
        <Separator />
        <div className="flex-1 overflow-y-auto">
          <NavList />
        </div>
        <Separator />
        <div className="space-y-2 p-4">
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
            className="fixed inset-0 bg-foreground/30"
            aria-label={t.common.closeNav}
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-sidebar-border bg-sidebar shadow-lg">
            <div className="flex h-16 items-center justify-between px-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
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
            <Separator />
            <div className="flex-1 overflow-y-auto">
              <NavList onNavigate={() => setMobileMenuOpen(false)} />
            </div>
            <Separator />
            <div className="space-y-2 p-4">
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
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-border bg-card/95 px-3 backdrop-blur-xs sm:gap-3 sm:px-4 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 lg:hidden"
              aria-label={t.common.openNav}
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <span className="truncate text-sm font-semibold lg:hidden">{env.appName}</span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Car className="hidden h-4 w-4 text-muted-foreground sm:block" aria-hidden="true" />
            {vehicles.length > 0 ? (
              <Select
                aria-label={t.common.activeVehicle}
                className="h-8 w-32 sm:w-52"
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

            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label={
                resolvedTheme === 'dark' ? t.common.switchToLight : t.common.switchToDark
              }
              title={resolvedTheme === 'dark' ? t.common.switchToLight : t.common.switchToDark}
              onClick={toggleTheme}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </div>
        </header>

        <PwaStatusBanners />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8 lg:py-8">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
