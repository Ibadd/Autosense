import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { Bell, CalendarPlus, CheckCircle2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  useMaintenanceRecords,
  useMaintenanceSchedules,
} from '@/features/maintenance/hooks'
import { StatusBadge } from '@/features/maintenance/StatusBadge'
import { useOdometerReadings } from '@/features/odometer/hooks'
import { getLatestOdometerReading } from '@/features/odometer/validation'
import { useLanguage } from '@/features/preferences/useLanguage'
import { useUserProfile } from '@/features/settings/hooks'
import { useActiveVehicle } from '@/features/vehicles/useActiveVehicle'
import { formatDate, formatOdometer, formatVehicleTitle, getTodayIsoDate } from '@/lib/format'
import { evaluateVehicleSchedules } from '@/lib/maintenance-engine'
import {
  buildMaintenanceCalendarIcs,
  buildMaintenanceReminders,
} from '@/lib/reminders'
import { cn } from '@/lib/utils'

const TRANSITION_MS = 180

interface DropdownCoords {
  top: number
  right: number
  isMobile: boolean
}

export function ReminderBell() {
  const { activeVehicle } = useActiveVehicle()
  const { data: profile } = useUserProfile()
  const { language, t } = useLanguage()
  const vehicleId = activeVehicle?.id ?? null

  const { data: schedules = [] } = useMaintenanceSchedules(vehicleId)
  const { data: records = [] } = useMaintenanceRecords(vehicleId)
  const { data: readings = [] } = useOdometerReadings(vehicleId)

  const [open, setOpen] = useState(false)
  const [rendered, setRendered] = useState(false)
  const [visible, setVisible] = useState(false)
  const [coords, setCoords] = useState<DropdownCoords>({ top: 64, right: 16, isMobile: false })

  const triggerRef = useRef<HTMLSpanElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const panelId = useId()
  const titleId = useId()

  const latestReading = getLatestOdometerReading(readings)
  const evaluation = useMemo(
    () =>
      evaluateVehicleSchedules(schedules, records, latestReading?.odometerKm ?? null, {
        defaultDueSoonKm: profile?.defaultDueSoonKm,
        defaultDueSoonDays: profile?.defaultDueSoonDays,
      }),
    [schedules, records, latestReading, profile],
  )

  const reminders = useMemo(
    () => buildMaintenanceReminders(evaluation.items),
    [evaluation.items],
  )

  const remindersEnabled = profile?.remindersEnabled ?? true
  const browserNotifsEnabled = profile?.browserNotificationsEnabled ?? false

  const updateCoords = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger || typeof window === 'undefined') return
    const rect = trigger.getBoundingClientRect()
    const isMobile = window.innerWidth < 640
    setCoords({
      top: Math.round(rect.bottom + 8),
      right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      isMobile,
    })
  }, [])

  const openDropdown = useCallback(() => {
    updateCoords()
    setOpen(true)
    setRendered(true)
  }, [updateCoords])

  const closeDropdown = useCallback(() => {
    setOpen(false)
    setVisible(false)
  }, [])

  const toggleDropdown = useCallback(() => {
    if (open) {
      closeDropdown()
    } else {
      openDropdown()
    }
  }, [open, openDropdown, closeDropdown])

  // Schedule smooth enter transition on next animation frame and unmount after exit transition
  useEffect(() => {
    if (open) {
      let raf2 = 0
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setVisible(true)
        })
      })
      return () => {
        window.cancelAnimationFrame(raf1)
        window.cancelAnimationFrame(raf2)
      }
    }

    if (!rendered) return
    const timer = window.setTimeout(() => {
      setRendered(false)
    }, TRANSITION_MS)
    return () => window.clearTimeout(timer)
  }, [open, rendered])

  // Keep anchored position updated on resize/scroll and close on outside click or Escape
  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (triggerRef.current?.contains(target)) return
      if (panelRef.current?.contains(target)) return
      closeDropdown()
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDropdown()
        triggerRef.current?.querySelector('button')?.focus()
      }
    }

    window.addEventListener('resize', updateCoords)
    window.addEventListener('scroll', updateCoords, true)
    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('resize', updateCoords)
      window.removeEventListener('scroll', updateCoords, true)
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, updateCoords, closeDropdown])

  // Optional opt-in browser notification (fires at most once per vehicle per day)
  useEffect(() => {
    if (!activeVehicle || !remindersEnabled || !browserNotifsEnabled) return
    if (typeof window === 'undefined' || !('Notification' in window)) return
    if (window.Notification.permission !== 'granted') return

    const urgent = reminders.filter((r) => r.status === 'overdue' || r.status === 'due')
    if (urgent.length === 0) return

    const storageKey = `autosense:notif:${activeVehicle.id}:${getTodayIsoDate()}`
    try {
      if (window.localStorage.getItem(storageKey)) return
      window.localStorage.setItem(storageKey, '1')
      const vehicleName = formatVehicleTitle(activeVehicle)
      new window.Notification(`AutoSense · ${vehicleName}`, {
        body: `${urgent.length} maintenance item(s) due or overdue: ${urgent
          .slice(0, 3)
          .map((u) => u.itemName)
          .join(', ')}`,
      })
    } catch {
      // Ignore storage or Notification errors cleanly
    }
  }, [activeVehicle, reminders, remindersEnabled, browserNotifsEnabled])

  if (!remindersEnabled) return null

  const datedCount = reminders.filter((r) => Boolean(r.nextDueDate)).length

  const handleExportIcs = () => {
    if (!activeVehicle || datedCount === 0) return
    const ics = buildMaintenanceCalendarIcs(reminders, formatVehicleTitle(activeVehicle))
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `autosense-reminders-${getTodayIsoDate()}.ics`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const dropdownNode = rendered ? (
    <div
      ref={panelRef}
      id={panelId}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      style={
        coords.isMobile
          ? { top: `${coords.top}px`, left: '12px', right: '12px' }
          : { top: `${coords.top}px`, right: `${coords.right}px` }
      }
      className={cn(
        'fixed z-50 flex max-h-[min(75vh,32rem)] flex-col overflow-hidden rounded-xl border border-border/70 bg-popover/98 text-popover-foreground shadow-xl backdrop-blur-md',
        'transition-all duration-150 ease-out motion-reduce:transition-none',
        coords.isMobile ? 'origin-top' : 'w-96 max-w-[calc(100vw-1.5rem)] origin-top-right',
        visible
          ? 'translate-y-0 scale-100 opacity-100'
          : '-translate-y-2 scale-[0.97] opacity-0 pointer-events-none',
      )}
    >
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-sm font-semibold tracking-tight text-foreground">
            {t.insights.remindersHeaderTitle}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {activeVehicle
              ? `${formatVehicleTitle(activeVehicle)} — ${t.insights.remindersHeaderDesc}`
              : t.insights.remindersHeaderDesc}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0"
          aria-label={t.common.close}
          onClick={closeDropdown}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3">
        {reminders.length === 0 ? (
          <div className="flex items-center gap-3 rounded-md bg-status-ok px-3.5 py-2.5 text-xs text-status-ok-foreground">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.insights.noRemindersTitle}</span>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {reminders.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{item.itemName}</span>
                  <StatusBadge status={item.status} />
                </div>
                <p className="text-xs text-muted-foreground">
                  {item.nextDueOdometerKm !== null
                    ? `${t.dashboard.mileageDue} ${formatOdometer(item.nextDueOdometerKm, language)}`
                    : null}
                  {item.nextDueOdometerKm !== null && item.nextDueDate ? ' · ' : null}
                  {item.nextDueDate
                    ? `${t.dashboard.dateDue} ${formatDate(item.nextDueDate, language)}`
                    : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/30 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {datedCount > 0 ? (
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={handleExportIcs}>
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {t.insights.exportCalendarBtn}
            </Button>
          ) : null}
          <Link to="/settings" onClick={closeDropdown}>
            <Button variant="ghost" size="sm" className="h-8 text-xs">
              {t.insights.reminderSettingsBtn}
            </Button>
          </Link>
        </div>
        <Link to="/maintenance" onClick={closeDropdown}>
          <Button size="sm" className="h-8 text-xs">
            {t.insights.goToMaintenanceBtn}
          </Button>
        </Link>
      </div>
    </div>
  ) : null

  return (
    <>
      <span ref={triggerRef} className="inline-flex">
        <Button
          variant="outline"
          size="icon"
          className={cn('relative h-8 w-8', open && 'bg-accent text-accent-foreground')}
          aria-label={t.insights.openReminderCenter}
          aria-expanded={open}
          aria-controls={rendered ? panelId : undefined}
          aria-haspopup="dialog"
          title={t.insights.openReminderCenter}
          onClick={toggleDropdown}
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {reminders.length > 0 ? (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground tabular-nums">
              {reminders.length > 9 ? '9+' : reminders.length}
            </span>
          ) : null}
        </Button>
      </span>

      {dropdownNode && typeof document !== 'undefined'
        ? createPortal(dropdownNode, document.body)
        : dropdownNode}
    </>
  )
}
