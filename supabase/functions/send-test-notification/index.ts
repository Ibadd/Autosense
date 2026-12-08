import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { requireAuthenticatedUser } from '../_shared/auth.ts'
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts'
import {
  buildBrevoEmailPayload,
  buildDedupeKey,
  getWibDateString,
  isStalePushStatus,
  sendBrevoEmail,
  type NotificationLanguage,
} from '../_shared/notifications.ts'

interface TestNotificationRequest {
  action?: 'status' | 'send'
  channel?: 'web_push' | 'email' | 'both'
  language?: NotificationLanguage
}

function getEnv(name: string): string | null {
  const val = Deno.env.get(name)?.trim()
  return val && val.length > 0 ? val : null
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed.', 405, 'METHOD_NOT_ALLOWED')
  }

  const authResult = await requireAuthenticatedUser(req)
  if ('error' in authResult) {
    return errorResponse(authResult.error, authResult.status, 'UNAUTHORIZED')
  }

  const { user } = authResult
  const vapidPublicKey = getEnv('VAPID_PUBLIC_KEY')
  const vapidPrivateKey = getEnv('VAPID_PRIVATE_KEY')
  const vapidSubject = getEnv('VAPID_SUBJECT') ?? 'mailto:notifications@autosense-red.vercel.app'
  const brevoApiKey = getEnv('BREVO_API_KEY')
  const brevoSenderEmail = getEnv('BREVO_SENDER_EMAIL')
  const brevoSenderName = getEnv('BREVO_SENDER_NAME') ?? 'AutoSense'
  const appBaseUrl = getEnv('APP_BASE_URL') ?? 'https://autosense-red.vercel.app'

  const vapidConfigured = Boolean(vapidPublicKey && vapidPrivateKey)
  const brevoConfigured = Boolean(brevoApiKey && brevoSenderEmail)

  let body: TestNotificationRequest
  try {
    body = (await req.json()) as TestNotificationRequest
  } catch {
    body = {}
  }

  if (body.action === 'status') {
    return jsonResponse({
      vapidPublicKey,
      vapidConfigured,
      brevoConfigured,
    })
  }

  const channel = body.channel ?? 'both'
  if (channel !== 'web_push' && channel !== 'email' && channel !== 'both') {
    return errorResponse('Invalid channel. Use web_push, email, or both.', 400, 'INVALID_CHANNEL')
  }

  const language: NotificationLanguage = body.language === 'en' ? 'en' : 'id'
  const supabaseUrl = getEnv('SUPABASE_URL')
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    return errorResponse('Supabase service role is not configured.', 500, 'SERVER_MISCONFIGURED')
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const todayWib = getWibDateString()
  const runId = crypto.randomUUID().slice(0, 8)

  let webPushResult: {
    status: 'sent' | 'not_configured' | 'no_subscription' | 'failed' | 'skipped'
    sentCount: number
    removedStaleCount: number
    message: string
  } = {
    status: 'skipped',
    sentCount: 0,
    removedStaleCount: 0,
    message: '',
  }

  let emailResult: {
    status: 'sent' | 'not_configured' | 'failed' | 'skipped'
    message: string
  } = {
    status: 'skipped',
    message: '',
  }

  // 1. Web Push test
  if (channel === 'web_push' || channel === 'both') {
    if (!vapidConfigured || !vapidPublicKey || !vapidPrivateKey) {
      webPushResult = {
        status: 'not_configured',
        sentCount: 0,
        removedStaleCount: 0,
        message: 'VAPID keys are not configured on the server.',
      }
    } else {
      webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)

      const { data: subs, error: subErr } = await admin
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth')
        .eq('user_id', user.id)

      if (subErr) {
        webPushResult = {
          status: 'failed',
          sentCount: 0,
          removedStaleCount: 0,
          message: subErr.message,
        }
      } else if (!subs || subs.length === 0) {
        webPushResult = {
          status: 'no_subscription',
          sentCount: 0,
          removedStaleCount: 0,
          message:
            language === 'id'
              ? 'Belum ada perangkat Web Push terdaftar. Aktifkan toggle Web Push terlebih dahulu.'
              : 'No Web Push device is subscribed yet. Enable Web Push first.',
        }
      } else {
        let sentCount = 0
        let removedStaleCount = 0
        const errors: string[] = []

        const pushPayload = JSON.stringify({
          title:
            language === 'id'
              ? 'AutoSense — Notifikasi Tes'
              : 'AutoSense — Test Notification',
          body:
            language === 'id'
              ? 'Web Push aktif! Pengingat servis kendaraan akan muncul di perangkat ini.'
              : 'Web Push is active! Upcoming vehicle service reminders will appear on this device.',
          url: '/settings',
          tag: 'autosense-test',
        })

        for (const sub of subs) {
          try {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              pushPayload,
            )
            sentCount += 1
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
              removedStaleCount += 1
              await admin.from('push_subscriptions').delete().eq('id', sub.id)
            } else {
              errors.push(err instanceof Error ? err.message : 'Push delivery failed')
            }
          }
        }

        const pushStatus = sentCount > 0 ? 'sent' : 'failed'
        await admin.from('notification_delivery_logs').insert({
          user_id: user.id,
          channel: 'web_push',
          trigger_type: 'test',
          reminder_key: 'test',
          dedupe_key: buildDedupeKey({
            userId: user.id,
            scheduleId: null,
            triggerType: 'test',
            channel: 'web_push',
            dateWib: todayWib,
            uniqueSuffix: runId,
          }),
          status: pushStatus,
          error_message: errors.length > 0 ? errors.join('; ').slice(0, 900) : null,
        })

        webPushResult = {
          status: pushStatus,
          sentCount,
          removedStaleCount,
          message:
            sentCount > 0
              ? language === 'id'
                ? `Notifikasi Web Push terkirim ke ${sentCount} perangkat.`
                : `Web Push notification sent to ${sentCount} device(s).`
              : errors[0] ??
                (language === 'id'
                  ? 'Langganan perangkat sudah kedaluwarsa dan dihapus. Aktifkan ulang Web Push.'
                  : 'Push subscription expired and was cleaned up. Please re-enable Web Push.'),
        }
      }
    }
  }

  // 2. Brevo Email test
  if (channel === 'email' || channel === 'both') {
    if (!user.email) {
      emailResult = {
        status: 'failed',
        message: 'Authenticated account has no email address.',
      }
    } else {
      const brevoOutcome = await sendBrevoEmail(
        {
          apiKey: brevoApiKey,
          senderEmail: brevoSenderEmail,
          senderName: brevoSenderName,
        },
        (senderEmail, senderName) =>
          buildBrevoEmailPayload({
            toEmail: user.email as string,
            senderEmail,
            senderName,
            language,
            appBaseUrl,
            items: [],
            isTest: true,
          }),
      )

      const logStatus =
        brevoOutcome.status === 'sent'
          ? 'sent'
          : brevoOutcome.status === 'not_configured'
            ? 'skipped'
            : 'failed'

      await admin.from('notification_delivery_logs').insert({
        user_id: user.id,
        channel: 'email',
        trigger_type: 'test',
        reminder_key: 'test',
        dedupe_key: buildDedupeKey({
          userId: user.id,
          scheduleId: null,
          triggerType: 'test',
          channel: 'email',
          dateWib: todayWib,
          uniqueSuffix: runId,
        }),
        status: logStatus,
        error_message:
          brevoOutcome.status === 'failed'
            ? brevoOutcome.error.slice(0, 900)
            : brevoOutcome.status === 'not_configured'
              ? brevoOutcome.message.slice(0, 900)
              : null,
      })

      if (brevoOutcome.status === 'sent') {
        emailResult = {
          status: 'sent',
          message:
            language === 'id'
              ? `Email tes berhasil dikirim ke ${user.email}.`
              : `Test email sent to ${user.email}.`,
        }
      } else if (brevoOutcome.status === 'not_configured') {
        emailResult = {
          status: 'not_configured',
          message:
            language === 'id'
              ? 'Email Brevo belum dikonfigurasi di server (BREVO_API_KEY & BREVO_SENDER_EMAIL). Web Push tetap dapat digunakan.'
              : 'Brevo email is not configured on the server yet (BREVO_API_KEY & BREVO_SENDER_EMAIL). Web Push works independently.',
        }
      } else {
        emailResult = {
          status: 'failed',
          message: brevoOutcome.error,
        }
      }
    }
  }

  return jsonResponse({
    ok: true,
    vapidConfigured,
    brevoConfigured,
    webPush: webPushResult,
    email: emailResult,
  })
})
