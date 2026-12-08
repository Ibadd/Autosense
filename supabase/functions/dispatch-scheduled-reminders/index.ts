import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts'
import {
  buildBrevoEmailPayload,
  buildDedupeKey,
  evaluateProactiveTriggers,
  getWibDateString,
  isStalePushStatus,
  sendBrevoEmail,
  type NotificationPreferenceInput,
  type ReminderItemSummary,
} from '../_shared/notifications.ts'

function getEnv(name: string): string | null {
  const val = Deno.env.get(name)?.trim()
  return val && val.length > 0 ? val : null
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

function verifyCronSecret(req: Request, expectedSecret: string): boolean {
  const headerSecret = req.headers.get('x-cron-secret')?.trim()
  if (headerSecret && timingSafeEqual(headerSecret, expectedSecret)) {
    return true
  }
  const auth = req.headers.get('Authorization')?.trim()
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim()
    if (timingSafeEqual(token, expectedSecret)) return true
  }
  return false
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed.', 405, 'METHOD_NOT_ALLOWED')
  }

  const cronSecret = getEnv('CRON_SECRET')
  if (!cronSecret) {
    return errorResponse('CRON_SECRET is not configured.', 500, 'SERVER_MISCONFIGURED')
  }

  if (!verifyCronSecret(req, cronSecret)) {
    return errorResponse('Unauthorized cron caller.', 401, 'UNAUTHORIZED')
  }

  const supabaseUrl = getEnv('SUPABASE_URL')
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    return errorResponse('Supabase service role is not configured.', 500, 'SERVER_MISCONFIGURED')
  }

  const vapidPublicKey = getEnv('VAPID_PUBLIC_KEY')
  const vapidPrivateKey = getEnv('VAPID_PRIVATE_KEY')
  const vapidSubject = getEnv('VAPID_SUBJECT') ?? 'mailto:notifications@autosense-red.vercel.app'
  const brevoApiKey = getEnv('BREVO_API_KEY')
  const brevoSenderEmail = getEnv('BREVO_SENDER_EMAIL')
  const brevoSenderName = getEnv('BREVO_SENDER_NAME') ?? 'AutoSense'
  const appBaseUrl = getEnv('APP_BASE_URL') ?? 'https://autosense-red.vercel.app'

  const vapidConfigured = Boolean(vapidPublicKey && vapidPrivateKey)
  if (vapidConfigured && vapidPublicKey && vapidPrivateKey) {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Guard against Edge Function timeout (stay comfortably under 50s)
  const deadlineMs = Date.now() + 45_000
  const todayWib = getWibDateString()

  const { data: prefs, error: prefsErr } = await admin
    .from('notification_preferences')
    .select(
      'user_id, web_push_enabled, email_enabled, notify_days_before, notify_km_before, preferred_hour_wib, preferred_language',
    )
    .or('web_push_enabled.eq.true,email_enabled.eq.true')

  if (prefsErr) {
    return errorResponse(`Failed to query preferences: ${prefsErr.message}`, 500, 'DB_ERROR')
  }

  const summary = {
    dateWib: todayWib,
    usersEvaluated: 0,
    triggersMatched: 0,
    webPushSent: 0,
    webPushStaleRemoved: 0,
    emailsSent: 0,
    emailsSkippedNotConfigured: 0,
    dedupedSkipped: 0,
    failedCount: 0,
    stoppedEarlyForDeadline: false,
  }

  for (const pref of (prefs ?? []) as NotificationPreferenceInput[]) {
    if (Date.now() > deadlineMs) {
      summary.stoppedEarlyForDeadline = true
      break
    }

    summary.usersEvaluated += 1
    const userId = pref.user_id

    const [vehiclesRes, schedulesRes, recordsRes, readingsRes] = await Promise.all([
      admin
        .from('vehicles')
        .select('id, make, model, model_year, nickname')
        .eq('owner_id', userId),
      admin
        .from('maintenance_schedules')
        .select(
          'id, vehicle_id, item_name, interval_km, interval_months, baseline_last_service_date, baseline_last_service_odometer_km, is_active',
        )
        .eq('owner_id', userId)
        .eq('is_active', true),
      admin
        .from('maintenance_records')
        .select('vehicle_id, maintenance_schedule_id, service_date, odometer_km, is_completed, created_at')
        .eq('owner_id', userId)
        .eq('is_completed', true),
      admin
        .from('odometer_readings')
        .select('vehicle_id, odometer_km, reading_date, created_at')
        .eq('owner_id', userId)
        .order('reading_date', { ascending: false })
        .order('odometer_km', { ascending: false }),
    ])

    if (vehiclesRes.error || schedulesRes.error || recordsRes.error || readingsRes.error) {
      summary.failedCount += 1
      continue
    }

    const latestOdometerByVehicle: Record<string, number | null> = {}
    for (const reading of readingsRes.data ?? []) {
      if (!(reading.vehicle_id in latestOdometerByVehicle)) {
        latestOdometerByVehicle[reading.vehicle_id] = reading.odometer_km
      }
    }

    const triggers = evaluateProactiveTriggers({
      vehicles: vehiclesRes.data ?? [],
      schedules: schedulesRes.data ?? [],
      records: recordsRes.data ?? [],
      latestOdometerByVehicle,
      notifyDaysBefore: pref.notify_days_before ?? [7, 1],
      notifyKmBefore: pref.notify_km_before ?? 500,
      todayWib,
    })

    if (triggers.length === 0) continue
    summary.triggersMatched += triggers.length

    // Fetch existing dedupe keys for today for this user
    const candidateKeys: string[] = []
    for (const t of triggers) {
      if (pref.web_push_enabled) {
        candidateKeys.push(
          buildDedupeKey({
            userId,
            scheduleId: t.scheduleId,
            triggerType: t.triggerType,
            channel: 'web_push',
            dateWib: todayWib,
          }),
        )
      }
      if (pref.email_enabled) {
        candidateKeys.push(
          buildDedupeKey({
            userId,
            scheduleId: t.scheduleId,
            triggerType: t.triggerType,
            channel: 'email',
            dateWib: todayWib,
          }),
        )
      }
    }

    const { data: existingLogs } = await admin
      .from('notification_delivery_logs')
      .select('dedupe_key')
      .in('dedupe_key', candidateKeys)

    const existingKeySet = new Set((existingLogs ?? []).map((row) => row.dedupe_key))

    // 1. Web Push dispatch
    if (pref.web_push_enabled && vapidConfigured) {
      const pushTargets = triggers.filter((t) => {
        const key = buildDedupeKey({
          userId,
          scheduleId: t.scheduleId,
          triggerType: t.triggerType,
          channel: 'web_push',
          dateWib: todayWib,
        })
        if (existingKeySet.has(key)) {
          summary.dedupedSkipped += 1
          return false
        }
        return true
      })

      if (pushTargets.length > 0) {
        const { data: subs } = await admin
          .from('push_subscriptions')
          .select('id, endpoint, p256dh, auth')
          .eq('user_id', userId)

        if (subs && subs.length > 0) {
          for (const item of pushTargets) {
            const dedupeKey = buildDedupeKey({
              userId,
              scheduleId: item.scheduleId,
              triggerType: item.triggerType,
              channel: 'web_push',
              dateWib: todayWib,
            })

            const isId = pref.preferred_language !== 'en'
            const bodyText = buildPushBody(item, isId)
            const payload = JSON.stringify({
              title: isId
                ? `AutoSense: ${item.itemName}`
                : `AutoSense: ${item.itemName}`,
              body: bodyText,
              url: `/vehicles/${item.vehicleId}`,
              tag: `autosense-${item.scheduleId}-${item.triggerType}`,
            })

            let sentForItem = 0
            const itemErrors: string[] = []
            for (const sub of subs) {
              try {
                await webpush.sendNotification(
                  {
                    endpoint: sub.endpoint,
                    keys: { p256dh: sub.p256dh, auth: sub.auth },
                  },
                  payload,
                )
                sentForItem += 1
                await admin
                  .from('push_subscriptions')
                  .update({ last_used_at: new Date().toISOString() })
                  .eq('id', sub.id)
              } catch (err) {
                const statusCode =
                  typeof err === 'object' && err !== null && 'statusCode' in err
                    ? Number((err as { statusCode?: unknown }).statusCode)
                    : undefined
                if (isStalePushStatus(statusCode)) {
                  summary.webPushStaleRemoved += 1
                  await admin.from('push_subscriptions').delete().eq('id', sub.id)
                } else {
                  itemErrors.push(err instanceof Error ? err.message : 'Push failed')
                }
              }
            }

            const status = sentForItem > 0 ? 'sent' : 'failed'
            if (status === 'sent') summary.webPushSent += 1
            else summary.failedCount += 1

            await admin.from('notification_delivery_logs').insert({
              user_id: userId,
              vehicle_id: item.vehicleId,
              schedule_id: item.scheduleId,
              reminder_key: `${item.scheduleId}:${item.triggerType}`,
              channel: 'web_push',
              trigger_type: item.triggerType,
              dedupe_key: dedupeKey,
              status,
              error_message: itemErrors.length > 0 ? itemErrors.join('; ').slice(0, 900) : null,
            })
          }
        }
      }
    }

    // 2. Brevo Email dispatch (batched into 1 digest email per user per day)
    if (pref.email_enabled) {
      const emailTargets = triggers.filter((t) => {
        const key = buildDedupeKey({
          userId,
          scheduleId: t.scheduleId,
          triggerType: t.triggerType,
          channel: 'email',
          dateWib: todayWib,
        })
        if (existingKeySet.has(key)) {
          summary.dedupedSkipped += 1
          return false
        }
        return true
      })

      if (emailTargets.length > 0) {
        const { data: userRes } = await admin.auth.admin.getUserById(userId)
        const userEmail = userRes?.user?.email
        if (userEmail) {
          const outcome = await sendBrevoEmail(
            {
              apiKey: brevoApiKey,
              senderEmail: brevoSenderEmail,
              senderName: brevoSenderName,
            },
            (senderEmail, senderName) =>
              buildBrevoEmailPayload({
                toEmail: userEmail,
                senderEmail,
                senderName,
                language: pref.preferred_language === 'en' ? 'en' : 'id',
                appBaseUrl,
                items: emailTargets,
              }),
          )

          const logStatus =
            outcome.status === 'sent'
              ? 'sent'
              : outcome.status === 'not_configured'
                ? 'skipped'
                : 'failed'

          if (outcome.status === 'sent') summary.emailsSent += 1
          else if (outcome.status === 'not_configured') summary.emailsSkippedNotConfigured += 1
          else summary.failedCount += 1

          const rows = emailTargets.map((item) => ({
            user_id: userId,
            vehicle_id: item.vehicleId,
            schedule_id: item.scheduleId,
            reminder_key: `${item.scheduleId}:${item.triggerType}`,
            channel: 'email' as const,
            trigger_type: item.triggerType,
            dedupe_key: buildDedupeKey({
              userId,
              scheduleId: item.scheduleId,
              triggerType: item.triggerType,
              channel: 'email',
              dateWib: todayWib,
            }),
            status: logStatus,
            error_message:
              outcome.status === 'failed'
                ? outcome.error.slice(0, 900)
                : outcome.status === 'not_configured'
                  ? outcome.message.slice(0, 900)
                  : null,
          }))

          await admin.from('notification_delivery_logs').insert(rows)
        }
      }
    }
  }

  return jsonResponse({ ok: true, summary })
})

function buildPushBody(item: ReminderItemSummary, isId: boolean): string {
  if (item.triggerType === 'km_threshold' && item.remainingKm !== null) {
    return isId
      ? `${item.vehicleLabel} — sisa ${Math.max(0, item.remainingKm).toLocaleString('en-US')} km menuju target ${item.nextDueOdometerKm?.toLocaleString('en-US') ?? ''} km.`
      : `${item.vehicleLabel} — ${Math.max(0, item.remainingKm).toLocaleString('en-US')} km left until ${item.nextDueOdometerKm?.toLocaleString('en-US') ?? ''} km target.`
  }
  if (item.remainingDays !== null && item.remainingDays <= 0) {
    return isId
      ? `${item.vehicleLabel} — jatuh tempo hari ini (${item.nextDueDate ?? ''}).`
      : `${item.vehicleLabel} — due today (${item.nextDueDate ?? ''}).`
  }
  return isId
    ? `${item.vehicleLabel} — jatuh tempo dalam ${item.remainingDays ?? ''} hari (${item.nextDueDate ?? ''}).`
    : `${item.vehicleLabel} — due in ${item.remainingDays ?? ''} day(s) (${item.nextDueDate ?? ''}).`
}
