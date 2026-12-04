import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/useAuth'
import {
  createOdometerReading,
  deleteOdometerReading,
  listOdometerReadings,
  updateOdometerReading,
} from '@/features/odometer/api'
import type { OdometerFormValues } from '@/features/odometer/validation'

export const odometerKeys = {
  all: ['odometer'] as const,
  byVehicle: (vehicleId: string) => ['odometer', vehicleId] as const,
}

export function useOdometerReadings(vehicleId: string | null) {
  const { user, isConfigured } = useAuth()
  return useQuery({
    queryKey: vehicleId ? odometerKeys.byVehicle(vehicleId) : odometerKeys.all,
    queryFn: () => {
      if (!vehicleId) return Promise.resolve([])
      return listOdometerReadings(vehicleId)
    },
    enabled: Boolean(user && isConfigured && vehicleId),
  })
}

export function useCreateOdometerReading(vehicleId: string) {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  return useMutation({
    mutationFn: (values: OdometerFormValues) => {
      if (!user) throw new Error('You must be signed in to log an odometer reading.')
      return createOdometerReading(user.id, vehicleId, values)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: odometerKeys.byVehicle(vehicleId) })
    },
  })
}

export function useUpdateOdometerReading(vehicleId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ readingId, values }: { readingId: string; values: OdometerFormValues }) =>
      updateOdometerReading(readingId, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: odometerKeys.byVehicle(vehicleId) })
    },
  })
}

export function useDeleteOdometerReading(vehicleId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (readingId: string) => deleteOdometerReading(readingId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: odometerKeys.byVehicle(vehicleId) })
    },
  })
}
