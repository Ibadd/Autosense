import { detectIosSafari, detectStandaloneMode } from '@/lib/pwa/offlineCache'

export type NotificationChannel = 'web_push' | 'email'
export type NotificationTriggerType = 'h-7' | 'h-1' | 'km_threshold' | 'test'
export type NotificationLanguage = 'en' | 'id'

export interface ReminderItemSummary {
  vehicleId: string
  vehicleLabel: string
  scheduleId: string
  itemName: string
  triggerType: Exclude<NotificationTriggerType, 'test'>
  nextDueDate: string | null
  remainingDays: number | null
  nextDueOdometerKm: number | null
  remainingKm: number | null
}

export interface ScheduleRecordInput {
  id: string
  vehicle_id: string
  item_name: string
  interval_km: number | null
  interval_months: number | null
  baseline_last_service_date: string | null
  baseline_last_service_odometer_km: number | null
  is_active: boolean
}

export interface MaintenanceRecordInput {
  vehicle_id: string
  maintenance_schedule_id: string | null
  service_date: string
  odometer_km: number | null
  is_completed: boolean
  created_at: string
}

export interface VehicleInput {
  id: string
  make: string
  model: string
  model_year: number | null
  nickname: string | null
}

export interface BrevoConfig {
  apiKey: string | null
  senderEmail: string | null
  senderName: string
}

export interface BrevoEmailPayload {
  sender: { name: string; email: string }
  to: Array<{ email: string; name?: string }>
  subject: string
  htmlContent: string
  textContent: string
}

export interface BrowserPushSupport {
  supported: boolean
  permission: NotificationPermission | 'unsupported'
  isIosSafari: boolean
  isStandalone: boolean
  needsIosHomeScreen: boolean
}

export function getBrowserPushSupport(): BrowserPushSupport {
  const isIosSafari = detectIosSafari()
  const isStandalone = detectStandaloneMode()
  const needsIosHomeScreen = isIosSafari && !isStandalone

  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    return {
      supported: false,
      permission: 'unsupported',
      isIosSafari,
      isStandalone,
      needsIosHomeScreen,
    }
  }

  return {
    supported: !needsIosHomeScreen,
    permission: window.Notification.permission,
    isIosSafari,
    isStandalone,
    needsIosHomeScreen,
  }
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const buffer = new ArrayBuffer(rawData.length)
  const outputArray = new Uint8Array(buffer)
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export async function unsubscribeLocalPush(): Promise<string | null> {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return null
    }
    const registration = await navigator.serviceWorker.getRegistration('/')
    if (!registration?.pushManager) return null
    const existing = await registration.pushManager.getSubscription()
    if (!existing) return null
    const endpoint = existing.endpoint
    await existing.unsubscribe()
    return endpoint
  } catch {
    return null
  }
}

export function getWibDateString(now: Date = new Date()): string {
  const wibMs = now.getTime() + 7 * 60 * 60 * 1000
  const d = new Date(wibMs)
  const yyyy = d.getUTCFullYear()
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function formatVehicleLabel(vehicle: VehicleInput): string {
  const base = [vehicle.model_year, vehicle.make, vehicle.model].filter(Boolean).join(' ').trim()
  if (vehicle.nickname && vehicle.nickname.trim()) {
    return `${vehicle.nickname.trim()} (${base || 'Vehicle'})`
  }
  return base || 'Vehicle'
}

function parseIsoDateUtc(iso: string | null | undefined): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null
  }
  return dt
}

function addMonthsUtc(iso: string, months: number): string | null {
  const base = parseIsoDateUtc(iso)
  if (!base) return null
  const y = base.getUTCFullYear()
  const m = base.getUTCMonth()
  const d = base.getUTCDate()
  const targetMonth = m + months
  const targetYear = y + Math.floor(targetMonth / 12)
  const normalizedMonth = ((targetMonth % 12) + 12) % 12
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate()
  const clampedDay = Math.min(d, lastDayOfTargetMonth)
  const next = new Date(Date.UTC(targetYear, normalizedMonth, clampedDay))
  const yyyy = next.getUTCFullYear()
  const mm = String(next.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(next.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function diffDaysUtc(targetIso: string, todayIso: string): number | null {
  const target = parseIsoDateUtc(targetIso)
  const today = parseIsoDateUtc(todayIso)
  if (!target || !today) return null
  return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000))
}

export function evaluateProactiveTriggers(params: {
  vehicles: VehicleInput[]
  schedules: ScheduleRecordInput[]
  records: MaintenanceRecordInput[]
  latestOdometerByVehicle: Record<string, number | null>
  notifyDaysBefore: number[]
  notifyKmBefore: number
  todayWib: string
}): ReminderItemSummary[] {
  const vehicleMap = new Map(params.vehicles.map((v) => [v.id, v]))
  const notifyDays = new Set(params.notifyDaysBefore.filter((d) => Number.isInteger(d) && d >= 0))
  const matches: ReminderItemSummary[] = []

  for (const schedule of params.schedules) {
    if (!schedule.is_active) continue
    const vehicle = vehicleMap.get(schedule.vehicle_id)
    if (!vehicle) continue

    const completedLinked = params.records
      .filter(
        (r) =>
          r.is_completed &&
          r.maintenance_schedule_id === schedule.id &&
          r.vehicle_id === schedule.vehicle_id,
      )
      .sort((a, b) => {
        if (a.service_date !== b.service_date) return a.service_date < b.service_date ? 1 : -1
        const odoA = a.odometer_km ?? -1
        const odoB = b.odometer_km ?? -1
        if (odoA !== odoB) return odoB - odoA
        return a.created_at < b.created_at ? 1 : -1
      })

    const latestRecord = completedLinked[0] ?? null
    const latestRecordWithOdo = completedLinked.find((r) => typeof r.odometer_km === 'number') ?? null

    const recordDate = latestRecord?.service_date ?? null
    const manualDate = schedule.baseline_last_service_date ?? null
    const effectiveDate =
      recordDate && manualDate
        ? recordDate >= manualDate
          ? recordDate
          : manualDate
        : (recordDate ?? manualDate)

    const recordOdo = latestRecordWithOdo?.odometer_km ?? null
    const manualOdo = schedule.baseline_last_service_odometer_km ?? null
    const effectiveOdo: number | null =
      recordOdo !== null && manualOdo !== null
        ? manualDate && recordDate && manualDate > recordDate
          ? manualOdo
          : recordOdo
        : (recordOdo ?? manualOdo)

    let nextDueDate: string | null = null
    let remainingDays: number | null = null
    if (schedule.interval_months && schedule.interval_months > 0 && effectiveDate) {
      nextDueDate = addMonthsUtc(effectiveDate, schedule.interval_months)
      if (nextDueDate) {
        remainingDays = diffDaysUtc(nextDueDate, params.todayWib)
      }
    }

    const currentOdo = params.latestOdometerByVehicle[schedule.vehicle_id] ?? null
    let nextDueOdometerKm: number | null = null
    let remainingKm: number | null = null
    if (
      schedule.interval_km &&
      schedule.interval_km > 0 &&
      effectiveOdo !== null &&
      currentOdo !== null
    ) {
      nextDueOdometerKm = effectiveOdo + schedule.interval_km
      remainingKm = nextDueOdometerKm - currentOdo
    }

    const vehicleLabel = formatVehicleLabel(vehicle)

    if (remainingDays !== null) {
      if (notifyDays.has(7) && remainingDays === 7) {
        matches.push({
          vehicleId: vehicle.id,
          vehicleLabel,
          scheduleId: schedule.id,
          itemName: schedule.item_name,
          triggerType: 'h-7',
          nextDueDate,
          remainingDays,
          nextDueOdometerKm,
          remainingKm,
        })
      }
      if (notifyDays.has(1) && (remainingDays === 1 || remainingDays === 0)) {
        matches.push({
          vehicleId: vehicle.id,
          vehicleLabel,
          scheduleId: schedule.id,
          itemName: schedule.item_name,
          triggerType: 'h-1',
          nextDueDate,
          remainingDays,
          nextDueOdometerKm,
          remainingKm,
        })
      }
    }

    if (params.notifyKmBefore > 0 && remainingKm !== null && remainingKm <= params.notifyKmBefore) {
      matches.push({
        vehicleId: vehicle.id,
        vehicleLabel,
        scheduleId: schedule.id,
        itemName: schedule.item_name,
        triggerType: 'km_threshold',
        nextDueDate,
        remainingDays,
        nextDueOdometerKm,
        remainingKm,
      })
    }
  }

  return matches
}

export function buildDedupeKey(params: {
  userId: string
  scheduleId: string | null
  triggerType: NotificationTriggerType
  channel: NotificationChannel
  dateWib: string
  uniqueSuffix?: string
}): string {
  const scope = params.scheduleId ?? 'global'
  const base = `${params.userId}:${scope}:${params.triggerType}:${params.channel}:${params.dateWib}`
  return params.uniqueSuffix ? `${base}:${params.uniqueSuffix}` : base
}

export function filterUnsentByDedupeKey<T>(
  items: T[],
  getKey: (item: T) => string,
  existingKeys: ReadonlySet<string>,
): { unsent: T[]; skippedCount: number } {
  const seen = new Set<string>(existingKeys)
  const unsent: T[] = []
  let skippedCount = 0

  for (const item of items) {
    const key = getKey(item)
    if (seen.has(key)) {
      skippedCount += 1
      continue
    }
    seen.add(key)
    unsent.push(item)
  }

  return { unsent, skippedCount }
}

export function isStalePushStatus(statusCode: number | undefined): boolean {
  return statusCode === 404 || statusCode === 410
}

export async function dispatchPushWithCleanup(params: {
  subscriptions: Array<{ id: string; endpoint: string; p256dh: string; auth: string }>
  sendFn: (sub: { endpoint: string; keys: { p256dh: string; auth: string } }) => Promise<void>
  deleteStaleFn: (id: string) => Promise<void>
}): Promise<{ sentCount: number; removedStaleIds: string[]; errors: string[] }> {
  let sentCount = 0
  const removedStaleIds: string[] = []
  const errors: string[] = []

  for (const sub of params.subscriptions) {
    try {
      await params.sendFn({
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      })
      sentCount += 1
    } catch (err) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: unknown }).statusCode)
          : undefined
      if (isStalePushStatus(statusCode)) {
        await params.deleteStaleFn(sub.id)
        removedStaleIds.push(sub.id)
      } else {
        errors.push(err instanceof Error ? err.message : 'Push delivery failed')
      }
    }
  }

  return { sentCount, removedStaleIds, errors }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function buildBrevoEmailPayload(params: {
  toEmail: string
  senderEmail: string
  senderName: string
  language: NotificationLanguage
  appBaseUrl: string
  items: ReminderItemSummary[]
  isTest?: boolean
}): BrevoEmailPayload {
  const isId = params.language === 'id'
  const baseUrl = params.appBaseUrl.replace(/\/+$/, '')
  const targetUrl = `${baseUrl}/maintenance`

  if (params.isTest) {
    const subject = isId
      ? 'AutoSense — Tes Notifikasi Email Berhasil'
      : 'AutoSense — Test Email Notification'
    const heading = isId
      ? 'Notifikasi Email AutoSense Aktif'
      : 'AutoSense Email Notifications Active'
    const intro = isId
      ? 'Ini adalah email uji coba dari AutoSense. Anda akan menerima pengingat servis kendaraan secara otomatis sebelum jatuh tempo.'
      : 'This is a test email from AutoSense. You will receive proactive vehicle maintenance reminders before your scheduled service is due.'
    const ctaLabel = isId ? 'Buka AutoSense' : 'Open AutoSense'

    return {
      sender: { name: params.senderName, email: params.senderEmail },
      to: [{ email: params.toEmail }],
      subject,
      textContent: `${heading}\n\n${intro}\n\n${ctaLabel}: ${targetUrl}`,
      htmlContent: `<!doctype html><html><body style="margin:0;padding:24px;background:#f8fafc;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;"><div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;"><div style="background:#0f172a;color:#f8fafc;padding:20px 24px;"><strong style="font-size:18px;">AutoSense</strong></div><div style="padding:24px;"><h1 style="margin:0 0 12px;font-size:20px;color:#0f172a;">${escapeHtml(heading)}</h1><p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(intro)}</p><a href="${escapeHtml(targetUrl)}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px;font-weight:600;">${escapeHtml(ctaLabel)}</a></div></div></body></html>`,
    }
  }

  const count = params.items.length
  const first = params.items[0]
  const subject = isId
    ? count === 1
      ? `Pengingat Servis: ${first.itemName} (${first.vehicleLabel})`
      : `AutoSense: ${count} Pengingat Servis Kendaraan Mendekati Jatuh Tempo`
    : count === 1
      ? `Service Reminder: ${first.itemName} (${first.vehicleLabel})`
      : `AutoSense: ${count} Upcoming Vehicle Maintenance Reminders`

  const heading = isId ? 'Pengingat Servis Kendaraan' : 'Vehicle Maintenance Reminders'
  const intro = isId
    ? 'Berikut jadwal perawatan kendaraan Anda yang mendekati jatuh tempo:'
    : 'Here are your upcoming vehicle maintenance items:'
  const ctaLabel = isId ? 'Lihat Jadwal Perawatan' : 'View Maintenance Schedules'

  const rowsHtml = params.items
    .map((item) => {
      const dueParts: string[] = []
      if (item.nextDueDate) dueParts.push(item.nextDueDate)
      if (item.nextDueOdometerKm !== null) {
        dueParts.push(`${item.nextDueOdometerKm.toLocaleString('en-US')} km`)
      }
      return `<tr><td style="padding:12px;border-bottom:1px solid #e2e8f0;"><div style="font-weight:600;color:#0f172a;font-size:14px;">${escapeHtml(item.itemName)}</div><div style="color:#475569;font-size:13px;margin-top:2px;">${escapeHtml(item.vehicleLabel)}</div><div style="color:#0369a1;font-size:12px;margin-top:4px;">${escapeHtml(dueParts.join(' • ') || '-')}</div></td></tr>`
    })
    .join('')

  const textLines = params.items.map((item) => {
    const due = [
      item.nextDueDate ? `Date: ${item.nextDueDate}` : null,
      item.nextDueOdometerKm !== null ? `Odometer: ${item.nextDueOdometerKm} km` : null,
    ]
      .filter(Boolean)
      .join(' | ')
    return `- ${item.vehicleLabel}: ${item.itemName} (${due})`
  })

  return {
    sender: { name: params.senderName, email: params.senderEmail },
    to: [{ email: params.toEmail }],
    subject,
    textContent: `${heading}\n\n${intro}\n${textLines.join('\n')}\n\n${ctaLabel}: ${targetUrl}`,
    htmlContent: `<!doctype html><html><body style="margin:0;padding:24px;background:#f8fafc;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;"><div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;"><div style="background:#0f172a;color:#f8fafc;padding:20px 24px;"><strong style="font-size:18px;">AutoSense</strong></div><div style="padding:24px;"><h1 style="margin:0 0 8px;font-size:20px;color:#0f172a;">${escapeHtml(heading)}</h1><p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(intro)}</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:8px;border-collapse:collapse;margin-bottom:20px;">${rowsHtml}</table><a href="${escapeHtml(targetUrl)}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px;font-weight:600;">${escapeHtml(ctaLabel)}</a></div></div></body></html>`,
  }
}

export async function sendBrevoEmail(
  config: BrevoConfig,
  payloadBuilder: (senderEmail: string, senderName: string) => BrevoEmailPayload,
  fetchImpl: typeof fetch = fetch,
): Promise<
  | { status: 'not_configured'; message: string }
  | { status: 'sent'; messageId: string | null }
  | { status: 'failed'; error: string }
> {
  if (!config.apiKey || !config.senderEmail) {
    return {
      status: 'not_configured',
      message:
        'Brevo email provider is not configured yet (BREVO_API_KEY and BREVO_SENDER_EMAIL required).',
    }
  }

  const payload = payloadBuilder(config.senderEmail, config.senderName || 'AutoSense')
  const response = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': config.apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    const errText = await response.text().catch(() => '')
    return {
      status: 'failed',
      error: `Brevo API error (${response.status}): ${errText.slice(0, 300)}`,
    }
  }

  const data = (await response.json().catch(() => ({}))) as { messageId?: string }
  return {
    status: 'sent',
    messageId: data.messageId ?? null,
  }
}
