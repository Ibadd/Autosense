import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/useAuth'
import {
  createOdometerReading,
  deleteOdometerReading,
  listOdometerReadings,
  updateOdometerReading,
} from '@/features/odometer/api'
import type { OdometerFormValues } from '@/features/odometer/validation'
import { usePwa } from '@/features/pwa/usePwa'
import {
  isOfflineOrNetworkError,
  mergePendingOdometerReadings,
  PENDING_ID_PREFIX,
} from '@/lib/pwa/offlineSyncQueue'
import type { OdometerReading } from '@/types/domain'

export const odometerKeys = {
  all: ['odometer'] as const,
  byVehicle: (vehicleId: string) => ['odometer', vehicleId] as const,
}

export function useOdometerReadings(vehicleId: string | null) {
  const { user, isConfigured } = useAuth()
  const { syncQueue } = usePwa()
  const query = useQuery({
    queryKey: vehicleId ? odometerKeys.byVehicle(vehicleId) : odometerKeys.all,
    queryFn: () => {
      if (!vehicleId) return Promise.resolve([])
      return listOdometerReadings(vehicleId)
    },
    enabled: Boolean(user && isConfigured && vehicleId),
  })

  const mergedData = useMemo(
    () => mergePendingOdometerReadings(query.data, syncQueue, vehicleId),
    [query.data, syncQueue, vehicleId],
  )

  return {
    ...query,
    data: mergedData,
  }
}

export function useCreateOdometerReading(vehicleId: string) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { isOnline, enqueueOfflineMutation } = usePwa()

  return useMutation({
    networkMode: 'always',
    mutationFn: async (values: OdometerFormValues): Promise<OdometerReading> => {
      if (!user) throw new Error('You must be signed in to log an odometer reading.')

      const enqueueLocal = async (): Promise<OdometerReading> => {
        const queued = await enqueueOfflineMutation({
          userId: user.id,
          vehicleId,
          kind: 'odometer_create',
          payload: { values },
          summaryLabel: `${values.odometerKm.toLocaleString('en-US')} km`,
        })
        return {
          id: `${PENDING_ID_PREFIX}${queued.id}`,
          ownerId: user.id,
          vehicleId,
          maintenanceRecordId: null,
          readingDate: values.readingDate,
          odometerKm: values.odometerKm,
          source: 'manual',
          notes: values.notes ?? null,
          createdAt: queued.createdAt,
          pendingSyncStatus: queued.status,
          offlineMutationId: queued.id,
        }
      }

      if (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        return enqueueLocal()
      }

      try {
        return await createOdometerReading(user.id, vehicleId, values)
      } catch (err) {
        if (isOfflineOrNetworkError(err)) {
          return enqueueLocal()
        }
        throw err
      }
    },
    onSuccess: (created) => {
      if (!created.pendingSyncStatus) {
        queryClient.invalidateQueries({ queryKey: odometerKeys.byVehicle(vehicleId) })
      }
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
