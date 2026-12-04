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
  return useQuery({
    queryKey: vehicleId ? maintenanceKeys.records(vehicleId) : ['maintenance_records'],
    queryFn: () => {
      if (!vehicleId) return Promise.resolve([])
      return listMaintenanceRecords(vehicleId)
    },
    enabled: Boolean(user && isConfigured && vehicleId),
  })
}

export function useCreateMaintenanceRecord(vehicleId: string) {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  return useMutation({
    mutationFn: ({
      values,
      receiptFile,
    }: {
      values: MaintenanceRecordFormValues
      receiptFile?: File | null
    }) => {
      if (!user) throw new Error('You must be signed in to record maintenance.')
      return createMaintenanceRecord(user.id, vehicleId, values, receiptFile)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: maintenanceKeys.records(vehicleId) })
      queryClient.invalidateQueries({ queryKey: maintenanceKeys.schedules(vehicleId) })
      queryClient.invalidateQueries({ queryKey: odometerKeys.byVehicle(vehicleId) })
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
