import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/useAuth'
import {
  countPushSubscriptions,
  fetchNotificationChannelStatus,
  getNotificationPreferences,
  sendTestNotification,
  upsertNotificationPreferences,
  type NotificationPreferencesUpdate,
} from '@/features/notifications/api'

export const notificationKeys = {
  prefs: (userId: string) => ['notification_preferences', userId] as const,
  subCount: (userId: string) => ['push_subscriptions_count', userId] as const,
  channelStatus: ['notification_channel_status'] as const,
}

export function useNotificationPreferences() {
  const { user, isConfigured } = useAuth()
  return useQuery({
    queryKey: user ? notificationKeys.prefs(user.id) : ['notification_preferences'],
    queryFn: () => {
      if (!user) return Promise.resolve(null)
      return getNotificationPreferences(user.id)
    },
    enabled: Boolean(user && isConfigured),
  })
}

export function usePushSubscriptionCount() {
  const { user, isConfigured } = useAuth()
  return useQuery({
    queryKey: user ? notificationKeys.subCount(user.id) : ['push_subscriptions_count'],
    queryFn: () => {
      if (!user) return Promise.resolve(0)
      return countPushSubscriptions(user.id)
    },
    enabled: Boolean(user && isConfigured),
  })
}

export function useNotificationChannelStatus() {
  const { user, isConfigured } = useAuth()
  return useQuery({
    queryKey: notificationKeys.channelStatus,
    queryFn: fetchNotificationChannelStatus,
    enabled: Boolean(user && isConfigured),
    staleTime: 5 * 60 * 1000,
    retry: 0,
  })
}

export function useUpdateNotificationPreferences() {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  return useMutation({
    mutationFn: (values: NotificationPreferencesUpdate) => {
      if (!user) throw new Error('You must be signed in to update notification preferences.')
      return upsertNotificationPreferences(user.id, values)
    },
    onSuccess: (updated) => {
      if (user) {
        queryClient.setQueryData(notificationKeys.prefs(user.id), updated)
      }
    },
  })
}

export function useSendTestNotification() {
  return useMutation({
    mutationFn: (params: { channel: 'web_push' | 'email' | 'both'; language: 'en' | 'id' }) =>
      sendTestNotification(params.channel, params.language),
  })
}
