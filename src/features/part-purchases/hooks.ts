import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/useAuth'
import {
  createPartPurchase,
  deletePartPurchase,
  listPartPurchases,
  updatePartPurchase,
} from '@/features/part-purchases/api'
import type { PartPurchaseFormValues } from '@/features/part-purchases/schemas'
import { usePwa } from '@/features/pwa/usePwa'
import {
  isOfflineOrNetworkError,
  mergePendingPartPurchases,
  PENDING_ID_PREFIX,
} from '@/lib/pwa/offlineSyncQueue'
import type { PartPurchase } from '@/types/domain'

export const partPurchaseKeys = {
  byVehicle: (vehicleId: string) => ['part_purchases', vehicleId] as const,
}

export function usePartPurchases(vehicleId: string | null) {
  const { user, isConfigured } = useAuth()
  const { syncQueue } = usePwa()
  const query = useQuery({
    queryKey: vehicleId ? partPurchaseKeys.byVehicle(vehicleId) : ['part_purchases'],
    queryFn: () => {
      if (!vehicleId) return Promise.resolve([])
      return listPartPurchases(vehicleId)
    },
    enabled: Boolean(user && isConfigured && vehicleId),
  })

  const mergedData = useMemo(
    () => mergePendingPartPurchases(query.data, syncQueue, vehicleId),
    [query.data, syncQueue, vehicleId],
  )

  return {
    ...query,
    data: mergedData,
  }
}

export function useCreatePartPurchase(vehicleId: string) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { isOnline, enqueueOfflineMutation } = usePwa()

  return useMutation({
    networkMode: 'always',
    mutationFn: async ({
      values,
      receiptFile,
    }: {
      values: PartPurchaseFormValues
      receiptFile?: File | null
    }): Promise<PartPurchase> => {
      if (!user) throw new Error('You must be signed in to add a self-purchased item.')

      const enqueueLocal = async (): Promise<PartPurchase> => {
        const queued = await enqueueOfflineMutation({
          userId: user.id,
          vehicleId,
          kind: 'part_purchase_create',
          payload: { values },
          summaryLabel: values.itemName,
        })
        return {
          id: `${PENDING_ID_PREFIX}${queued.id}`,
          userId: user.id,
          vehicleId,
          itemName: values.itemName,
          category: values.category,
          purchaseDate: values.purchaseDate,
          quantity: values.quantity,
          unitPrice: values.unitPrice,
          totalCost: values.totalCost,
          currencyCode: values.currencyCode,
          vendorOrStore: values.vendorOrStore ?? null,
          brandOrPartNumber: values.brandOrPartNumber ?? null,
          notes: values.notes ?? null,
          receiptUrl: null,
          linkedServiceRecordId: values.linkedServiceRecordId ?? null,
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
        return await createPartPurchase(user.id, vehicleId, values, receiptFile)
      } catch (err) {
        if (isOfflineOrNetworkError(err) && !receiptFile) {
          return enqueueLocal()
        }
        throw err
      }
    },
    onSuccess: (created) => {
      if (!created.pendingSyncStatus) {
        queryClient.invalidateQueries({ queryKey: partPurchaseKeys.byVehicle(vehicleId) })
      }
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
