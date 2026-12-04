import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '@/features/auth/useAuth'
import { useVehicles } from '@/features/vehicles/hooks'
import {
  ActiveVehicleContext,
  type ActiveVehicleContextValue,
} from '@/features/vehicles/useActiveVehicle'

function getStorageKey(userId: string): string {
  return `autosense:activeVehicle:${userId}`
}

function readStoredVehicleId(userId: string | null): string | null {
  if (!userId) return null
  try {
    return window.localStorage.getItem(getStorageKey(userId))
  } catch {
    return null
  }
}

export function ActiveVehicleProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { data: vehicles = [], isLoading, error } = useVehicles()
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    readStoredVehicleId(user?.id ?? null),
  )

  const setActiveVehicleId = useCallback(
    (id: string | null) => {
      setSelectedId(id)
      if (!user) return
      try {
        if (id) {
          window.localStorage.setItem(getStorageKey(user.id), id)
        } else {
          window.localStorage.removeItem(getStorageKey(user.id))
        }
      } catch {
        // Ignore storage errors in restricted environments
      }
    },
    [user],
  )

  const activeVehicle = useMemo(() => {
    if (vehicles.length === 0) return null
    if (selectedId) {
      const matched = vehicles.find((vehicle) => vehicle.id === selectedId)
      if (matched) return matched
    }
    return vehicles[0]
  }, [vehicles, selectedId])

  const value = useMemo<ActiveVehicleContextValue>(
    () => ({
      vehicles,
      activeVehicle,
      activeVehicleId: activeVehicle?.id ?? null,
      setActiveVehicleId,
      isLoading,
      error: error instanceof Error ? error : null,
    }),
    [vehicles, activeVehicle, setActiveVehicleId, isLoading, error],
  )

  return <ActiveVehicleContext.Provider value={value}>{children}</ActiveVehicleContext.Provider>
}
