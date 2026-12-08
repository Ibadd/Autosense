import type { Database } from '@/lib/database.types'
import { toError } from '@/lib/errors'
import { requireSupabase } from '@/lib/supabase'

type PrefRow = Database['public']['Tables']['notification_preferences']['Row']

export interface NotificationPreferences {
  userId: string
  webPushEnabled: boolean
  emailEnabled: boolean
  notifyDaysBefore: number[]
  notifyKmBefore: number
  preferredHourWib: number
  preferredLanguage: 'en' | 'id'
  updatedAt: string | null
}

export interface NotificationPreferencesUpdate {
  webPushEnabled: boolean
  emailEnabled: boolean
  notifyDaysBefore: number[]
  notifyKmBefore: number
  preferredHourWib?: number
  preferredLanguage?: 'en' | 'id'
}

export interface NotificationChannelStatus {
  vapidPublicKey: string | null
  vapidConfigured: boolean
  brevoConfigured: boolean
}

export interface TestNotificationResponse {
  ok: boolean
  vapidConfigured: boolean
  brevoConfigured: boolean
  webPush: {
    status: 'sent' | 'not_configured' | 'no_subscription' | 'failed' | 'skipped'
    sentCount: number
    removedStaleCount: number
    message: string
  }
  email: {
    status: 'sent' | 'not_configured' | 'failed' | 'skipped'
    message: string
  }
}

function mapPrefRow(row: PrefRow): NotificationPreferences {
  return {
    userId: row.user_id,
    webPushEnabled: row.web_push_enabled,
    emailEnabled: row.email_enabled,
    notifyDaysBefore: Array.isArray(row.notify_days_before) ? row.notify_days_before : [7, 1],
    notifyKmBefore: row.notify_km_before,
    preferredHourWib: row.preferred_hour_wib,
    preferredLanguage: row.preferred_language === 'en' ? 'en' : 'id',
    updatedAt: row.updated_at,
  }
}

export function defaultNotificationPreferences(userId: string): NotificationPreferences {
  return {
    userId,
    webPushEnabled: false,
    emailEnabled: false,
    notifyDaysBefore: [7, 1],
    notifyKmBefore: 500,
    preferredHourWib: 8,
    preferredLanguage: 'id',
    updatedAt: null,
  }
}

export async function getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('notification_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw toError(error, 'Failed to load notification preferences.')
  return data ? mapPrefRow(data) : defaultNotificationPreferences(userId)
}

export async function upsertNotificationPreferences(
  userId: string,
  values: NotificationPreferencesUpdate,
): Promise<NotificationPreferences> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('notification_preferences')
    .upsert(
      {
        user_id: userId,
        web_push_enabled: values.webPushEnabled,
        email_enabled: values.emailEnabled,
        notify_days_before: values.notifyDaysBefore,
        notify_km_before: values.notifyKmBefore,
        preferred_hour_wib: values.preferredHourWib ?? 8,
        preferred_language: values.preferredLanguage ?? 'id',
      },
      { onConflict: 'user_id' },
    )
    .select('*')
    .single()

  if (error) throw toError(error, 'Failed to save notification preferences.')
  return mapPrefRow(data)
}

export async function countPushSubscriptions(userId: string): Promise<number> {
  const supabase = requireSupabase()
  const { count, error } = await supabase
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)

  if (error) throw toError(error, 'Failed to load push subscriptions.')
  return count ?? 0
}

export async function savePushSubscription(
  userId: string,
  subscription: { endpoint: string; p256dh: string; auth: string },
  userAgent: string | null,
): Promise<void> {
  const supabase = requireSupabase()
  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint: subscription.endpoint,
      p256dh: subscription.p256dh,
      auth: subscription.auth,
      user_agent: userAgent ? userAgent.slice(0, 500) : null,
      last_used_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,endpoint' },
  )

  if (error) throw toError(error, 'Failed to save Web Push subscription.')
}

export async function deletePushSubscriptionByEndpoint(
  userId: string,
  endpoint: string,
): Promise<void> {
  const supabase = requireSupabase()
  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('user_id', userId)
    .eq('endpoint', endpoint)

  if (error) throw toError(error, 'Failed to remove Web Push subscription.')
}

export async function fetchNotificationChannelStatus(): Promise<NotificationChannelStatus> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.functions.invoke('send-test-notification', {
    body: { action: 'status' },
  })
  if (error) {
    throw toError(error, 'Unable to check notification channel status.')
  }
  const parsed = (data ?? {}) as Partial<NotificationChannelStatus>
  return {
    vapidPublicKey: typeof parsed.vapidPublicKey === 'string' ? parsed.vapidPublicKey : null,
    vapidConfigured: Boolean(parsed.vapidConfigured),
    brevoConfigured: Boolean(parsed.brevoConfigured),
  }
}

export async function sendTestNotification(
  channel: 'web_push' | 'email' | 'both',
  language: 'en' | 'id',
): Promise<TestNotificationResponse> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.functions.invoke('send-test-notification', {
    body: { action: 'send', channel, language },
  })
  if (error) {
    throw toError(error, 'Failed to send test notification.')
  }
  return data as TestNotificationResponse
}
