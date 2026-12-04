import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/useAuth'
import {
  createVehicle,
  deleteVehicle,
  listVehicles,
  updateVehicle,
} from '@/features/vehicles/api'
import type { VehicleFormValues } from '@/features/vehicles/schemas'

export const vehicleKeys = {
  all: ['vehicles'] as const,
}

export function useVehicles() {
  const { user, isConfigured } = useAuth()
  return useQuery({
    queryKey: vehicleKeys.all,
    queryFn: listVehicles,
    enabled: Boolean(user && isConfigured),
  })
}

export function useCreateVehicle() {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  return useMutation({
    mutationFn: (values: VehicleFormValues) => {
      if (!user) throw new Error('You must be signed in to add a vehicle.')
      return createVehicle(user.id, values)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: vehicleKeys.all })
      queryClient.invalidateQueries({ queryKey: ['odometer'] })
    },
  })
}

export function useUpdateVehicle() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ vehicleId, values }: { vehicleId: string; values: VehicleFormValues }) =>
      updateVehicle(vehicleId, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: vehicleKeys.all })
    },
  })
}

export function useDeleteVehicle() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (vehicleId: string) => deleteVehicle(vehicleId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: vehicleKeys.all })
      queryClient.invalidateQueries({ queryKey: ['odometer'] })
    },
  })
}
