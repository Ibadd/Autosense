import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Bell, CalendarPlus, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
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

export function ReminderBell() {
  const { activeVehicle } = useActiveVehicle()
  const { data: profile } = useUserProfile()
  const { language, t } = useLanguage()
  const vehicleId = activeVehicle?.id ?? null

  const { data: schedules = [] } = useMaintenanceSchedules(vehicleId)
  const { data: records = [] } = useMaintenanceRecords(vehicleId)
  const { data: readings = [] } = useOdometerReadings(vehicleId)

  const [open, setOpen] = useState(false)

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

  return (
    <>
      <Button
        variant="outline"
        size="icon"
        className="relative h-8 w-8"
        aria-label={t.insights.openReminderCenter}
        title={t.insights.openReminderCenter}
        onClick={() => setOpen(true)}
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {reminders.length > 0 ? (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
            {reminders.length > 9 ? '9+' : reminders.length}
          </span>
        ) : null}
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t.insights.remindersHeaderTitle}
        description={
          activeVehicle
            ? `${formatVehicleTitle(activeVehicle)} — ${t.insights.remindersHeaderDesc}`
            : t.insights.remindersHeaderDesc
        }
        className="max-w-lg"
      >
        <div className="space-y-4">
          {reminders.length === 0 ? (
            <div className="flex items-center gap-3 rounded-md bg-status-ok px-4 py-3 text-sm text-status-ok-foreground">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.insights.noRemindersTitle}</span>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {reminders.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">{item.itemName}</span>
                      <StatusBadge status={item.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.nextDueOdometerKm !== null
                        ? `${t.dashboard.mileageDue} ${formatOdometer(item.nextDueOdometerKm, language)}`
                        : null}
                      {item.nextDueOdometerKm !== null && item.nextDueDate ? ' · ' : null}
                      {item.nextDueDate
                        ? `${t.dashboard.dateDue} ${formatDate(item.nextDueDate, language)}`
                        : null}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <div className="flex flex-wrap gap-2">
              {datedCount > 0 ? (
                <Button variant="outline" size="sm" onClick={handleExportIcs}>
                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.insights.exportCalendarBtn}
                </Button>
              ) : null}
              <Link to="/settings" onClick={() => setOpen(false)}>
                <Button variant="ghost" size="sm">
                  {t.insights.reminderSettingsBtn}
                </Button>
              </Link>
            </div>
            <Link to="/maintenance" onClick={() => setOpen(false)}>
              <Button size="sm">{t.insights.goToMaintenanceBtn}</Button>
            </Link>
          </div>
        </div>
      </Dialog>
    </>
  )
}
