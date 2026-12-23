import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/useAuth'
import {
  createMaintenanceRecord,
  createMaintenanceSchedule,
  deleteMaintenanceRecord,
  deleteMaintenanceSchedule,
  listMaintenanceRecords,
  listMaintenanceSchedules,
  toggleMaintenanceScheduleActive,
  updateMaintenanceRecord,
  updateMaintenanceSchedule,
} from '@/features/maintenance/api'
import type {
  MaintenanceRecordFormValues,
  MaintenanceScheduleFormValues,
} from '@/features/maintenance/schemas'
import { odometerKeys } from '@/features/odometer/hooks'
import { usePwa } from '@/features/pwa/usePwa'
import {
  isOfflineOrNetworkError,
  mergePendingMaintenanceRecords,
  PENDING_ID_PREFIX,
} from '@/lib/pwa/offlineSyncQueue'
import type { MaintenanceRecord } from '@/types/domain'

export const maintenanceKeys = {
  schedules: (vehicleId: string) => ['maintenance_schedules', vehicleId] as const,
  records: (vehicleId: string) => ['maintenance_records', vehicleId] as const,
}

export function useMaintenanceSchedules(vehicleId: string | null) {
  const { user, isConfigured } = useAuth()
  return useQuery({
    queryKey: vehicleId ? maintenanceKeys.schedules(vehicleId) : ['maintenance_schedules'],
    queryFn: () => {
      if (!vehicleId) return Promise.resolve([])
      return listMaintenanceSchedules(vehicleId)
    },
    enabled: Boolean(user && isConfigured && vehicleId),
  })
}

export function useCreateMaintenanceSchedule(vehicleId: string) {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  return useMutation({
    mutationFn: (values: MaintenanceScheduleFormValues) => {
      if (!user) throw new Error('You must be signed in to create a schedule.')
      return createMaintenanceSchedule(user.id, vehicleId, values)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: maintenanceKeys.schedules(vehicleId) })
    },
  })
}

export function useUpdateMaintenanceSchedule(vehicleId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      scheduleId,
      values,
    }: {
      scheduleId: string
      values: MaintenanceScheduleFormValues
    }) => updateMaintenanceSchedule(scheduleId, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: maintenanceKeys.schedules(vehicleId) })
    },
  })
}

export function useToggleMaintenanceSchedule(vehicleId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ scheduleId, isActive }: { scheduleId: string; isActive: boolean }) =>
      toggleMaintenanceScheduleActive(scheduleId, isActive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: maintenanceKeys.schedules(vehicleId) })
    },
  })
}

export function useDeleteMaintenanceSchedule(vehicleId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (scheduleId: string) => deleteMaintenanceSchedule(scheduleId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: maintenanceKeys.schedules(vehicleId) })
      queryClient.invalidateQueries({ queryKey: maintenanceKeys.records(vehicleId) })
    },
  })
}

export function useMaintenanceRecords(vehicleId: string | null) {
  const { user, isConfigured } = useAuth()
  const { syncQueue } = usePwa()
  const query = useQuery({
    queryKey: vehicleId ? maintenanceKeys.records(vehicleId) : ['maintenance_records'],
    queryFn: () => {
      if (!vehicleId) return Promise.resolve([])
      return listMaintenanceRecords(vehicleId)
    },
    enabled: Boolean(user && isConfigured && vehicleId),
  })

  const mergedData = useMemo(
    () => mergePendingMaintenanceRecords(query.data, syncQueue, vehicleId),
    [query.data, syncQueue, vehicleId],
  )

  return {
    ...query,
    data: mergedData,
  }
}

export function useCreateMaintenanceRecord(vehicleId: string) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { isOnline, enqueueOfflineMutation } = usePwa()

  return useMutation({
    networkMode: 'always',
    mutationFn: async ({
      values,
      receiptFile,
    }: {
      values: MaintenanceRecordFormValues
      receiptFile?: File | null
    }): Promise<MaintenanceRecord> => {
      if (!user) throw new Error('You must be signed in to record maintenance.')

      const enqueueLocal = async (): Promise<MaintenanceRecord> => {
        const queued = await enqueueOfflineMutation({
          userId: user.id,
          vehicleId,
          kind: 'maintenance_record_create',
          payload: { values },
          summaryLabel: values.title,
        })
        return {
          id: `${PENDING_ID_PREFIX}${queued.id}`,
          ownerId: user.id,
          vehicleId,
          maintenanceScheduleId: values.maintenanceScheduleId ?? null,
          serviceDate: values.serviceDate,
          odometerKm: values.odometerKm ?? null,
          title: values.title,
          category: values.category ?? null,
          description: values.description ?? null,
          workshopName: values.workshopName ?? null,
          costAmount: values.costAmount ?? null,
          currencyCode:
            values.costAmount !== null
              ? (values.currencyCode ?? 'USD')
              : (values.currencyCode ?? null),
          isCompleted: values.isCompleted,
          receiptPath: null,
          notes: values.notes ?? null,
          createdAt: queued.createdAt,
          updatedAt: queued.createdAt,
          pendingSyncStatus: queued.status,
          offlineMutationId: queued.id,
        }
      }

      if (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        return enqueueLocal()
      }

      try {
        return await createMaintenanceRecord(user.id, vehicleId, values, receiptFile)
      } catch (err) {
        if (isOfflineOrNetworkError(err) && !receiptFile) {
          return enqueueLocal()
        }
        throw err
      }
    },
    onSuccess: (created) => {
      if (!created.pendingSyncStatus) {
        queryClient.invalidateQueries({ queryKey: maintenanceKeys.records(vehicleId) })
        queryClient.invalidateQueries({ queryKey: maintenanceKeys.schedules(vehicleId) })
        queryClient.invalidateQueries({ queryKey: odometerKeys.byVehicle(vehicleId) })
      }
    },
  })
}

export function useUpdateMaintenanceRecord(vehicleId: string) {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  return useMutation({
    mutationFn: ({
      existingRecord,
      values,
      receiptFile,
      removeExistingReceipt,
    }: {
      existingRecord: MaintenanceRecord
      values: MaintenanceRecordFormValues
      receiptFile?: File | null
      removeExistingReceipt?: boolean
    }) => {
      if (!user) throw new Error('You must be signed in to edit maintenance records.')
      return updateMaintenanceRecord(user.id, existingRecord, values, {
        receiptFile,
        removeExistingReceipt,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: maintenanceKeys.records(vehicleId) })
      queryClient.invalidateQueries({ queryKey: maintenanceKeys.schedules(vehicleId) })
    },
  })
}

export function useDeleteMaintenanceRecord(vehicleId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (record: MaintenanceRecord) => deleteMaintenanceRecord(record),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: maintenanceKeys.records(vehicleId) })
      queryClient.invalidateQueries({ queryKey: maintenanceKeys.schedules(vehicleId) })
      queryClient.invalidateQueries({ queryKey: odometerKeys.byVehicle(vehicleId) })
    },
  })
}
