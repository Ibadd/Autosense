import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/useAuth'
import {
  createPartPurchase,
  deletePartPurchase,
  listPartPurchases,
  updatePartPurchase,
} from '@/features/part-purchases/api'
import type { PartPurchaseFormValues } from '@/features/part-purchases/schemas'
import type { PartPurchase } from '@/types/domain'

export const partPurchaseKeys = {
  byVehicle: (vehicleId: string) => ['part_purchases', vehicleId] as const,
}

export function usePartPurchases(vehicleId: string | null) {
  const { user, isConfigured } = useAuth()
  return useQuery({
    queryKey: vehicleId ? partPurchaseKeys.byVehicle(vehicleId) : ['part_purchases'],
    queryFn: () => {
      if (!vehicleId) return Promise.resolve([])
      return listPartPurchases(vehicleId)
    },
    enabled: Boolean(user && isConfigured && vehicleId),
  })
}

export function useCreatePartPurchase(vehicleId: string) {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  return useMutation({
    mutationFn: ({
      values,
      receiptFile,
    }: {
      values: PartPurchaseFormValues
      receiptFile?: File | null
    }) => {
      if (!user) throw new Error('You must be signed in to add a self-purchased item.')
      return createPartPurchase(user.id, vehicleId, values, receiptFile)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: partPurchaseKeys.byVehicle(vehicleId) })
    },
  })
}

export function useUpdatePartPurchase(vehicleId: string) {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  return useMutation({
    mutationFn: ({
      existingPurchase,
      values,
      receiptFile,
      removeExistingReceipt,
    }: {
      existingPurchase: PartPurchase
      values: PartPurchaseFormValues
      receiptFile?: File | null
      removeExistingReceipt?: boolean
    }) => {
      if (!user) throw new Error('You must be signed in to edit a self-purchased item.')
      return updatePartPurchase(user.id, existingPurchase, values, {
        receiptFile,
        removeExistingReceipt,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: partPurchaseKeys.byVehicle(vehicleId) })
    },
  })
}

export function useDeletePartPurchase(vehicleId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (purchase: PartPurchase) => deletePartPurchase(purchase),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: partPurchaseKeys.byVehicle(vehicleId) })
    },
  })
}
