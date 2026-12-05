import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createObdSession,
  deleteObdSession,
  listObdSessions,
  type CreateObdSessionInput,
} from '@/features/obd/api'

export function obdSessionsQueryKey(vehicleId: string) {
  return ['obd-sessions', vehicleId] as const
}

export function useObdSessions(vehicleId: string | null) {
  return useQuery({
    queryKey: vehicleId ? obdSessionsQueryKey(vehicleId) : ['obd-sessions', 'none'],
    queryFn: () => (vehicleId ? listObdSessions(vehicleId) : Promise.resolve([])),
    enabled: Boolean(vehicleId),
  })
}

export function useCreateObdSession(vehicleId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Omit<CreateObdSessionInput, 'vehicleId'>) =>
      createObdSession({ ...input, vehicleId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: obdSessionsQueryKey(vehicleId) })
    },
  })
}

export function useDeleteObdSession(vehicleId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (sessionId: string) => deleteObdSession(sessionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: obdSessionsQueryKey(vehicleId) })
    },
  })
}
