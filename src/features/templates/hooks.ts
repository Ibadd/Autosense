import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { maintenanceKeys } from '@/features/maintenance/hooks'
import {
  applyTemplateItemsToVehicle,
  createMaintenanceTemplate,
  deleteMaintenanceTemplate,
  listMaintenanceTemplates,
  type CreateMaintenanceTemplateInput,
} from '@/features/templates/api'
import type { MaintenanceTemplateItem } from '@/types/domain'

export const maintenanceTemplatesQueryKey = ['maintenance_templates'] as const

export function useMaintenanceTemplates() {
  return useQuery({
    queryKey: maintenanceTemplatesQueryKey,
    queryFn: listMaintenanceTemplates,
  })
}

export function useCreateMaintenanceTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateMaintenanceTemplateInput) => createMaintenanceTemplate(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: maintenanceTemplatesQueryKey })
    },
  })
}

export function useDeleteMaintenanceTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (templateId: string) => deleteMaintenanceTemplate(templateId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: maintenanceTemplatesQueryKey })
    },
  })
}

export function useApplyMaintenanceTemplate(vehicleId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (params: { items: MaintenanceTemplateItem[]; sourceReference: string }) =>
      applyTemplateItemsToVehicle(vehicleId, params.items, params.sourceReference),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: maintenanceKeys.schedules(vehicleId) })
    },
  })
}
