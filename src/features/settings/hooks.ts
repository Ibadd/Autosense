import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/useAuth'
import {
  getUserProfile,
  upsertUserProfile,
  type ProfileSettingsValues,
} from '@/features/settings/api'

export const profileKeys = {
  byUser: (userId: string) => ['user_profile', userId] as const,
}

export function useUserProfile() {
  const { user, isConfigured } = useAuth()
  return useQuery({
    queryKey: user ? profileKeys.byUser(user.id) : ['user_profile'],
    queryFn: () => {
      if (!user) return Promise.resolve(null)
      return getUserProfile(user.id)
    },
    enabled: Boolean(user && isConfigured),
  })
}

export function useUpdateUserProfile() {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  return useMutation({
    mutationFn: (values: ProfileSettingsValues) => {
      if (!user) throw new Error('You must be signed in to update settings.')
      return upsertUserProfile(user.id, values)
    },
    onSuccess: () => {
      if (user) {
        queryClient.invalidateQueries({ queryKey: profileKeys.byUser(user.id) })
      }
    },
  })
}
