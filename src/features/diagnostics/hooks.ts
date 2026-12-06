import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createDiagnosticSession,
  deleteDiagnosticSession,
  listDiagnosticSessions,
  type CreateDiagnosticSessionInput,
} from '@/features/diagnostics/api'

export function diagnosticSessionsQueryKey(vehicleId: string | null) {
  return ['diagnostic_sessions', vehicleId] as const
}

export function useDiagnosticSessions(vehicleId: string | null) {
  return useQuery({
    queryKey: diagnosticSessionsQueryKey(vehicleId),
    queryFn: () => listDiagnosticSessions(vehicleId!),
    enabled: Boolean(vehicleId),
  })
}

export function useCreateDiagnosticSession(vehicleId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Omit<CreateDiagnosticSessionInput, 'vehicleId'>) =>
      createDiagnosticSession({ ...input, vehicleId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: diagnosticSessionsQueryKey(vehicleId) })
    },
  })
}

export function useDeleteDiagnosticSession(vehicleId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (sessionId: string) => deleteDiagnosticSession(sessionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: diagnosticSessionsQueryKey(vehicleId) })
    },
  })
}
