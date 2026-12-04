import { createContext, useContext } from 'react'
import type { Vehicle } from '@/types/domain'

export interface ActiveVehicleContextValue {
  vehicles: Vehicle[]
  activeVehicle: Vehicle | null
  activeVehicleId: string | null
  setActiveVehicleId: (id: string | null) => void
  isLoading: boolean
  error: Error | null
}

export const ActiveVehicleContext = createContext<ActiveVehicleContextValue | null>(null)

export function useActiveVehicle(): ActiveVehicleContextValue {
  const context = useContext(ActiveVehicleContext)
  if (!context) {
    throw new Error('useActiveVehicle must be used inside ActiveVehicleProvider')
  }
  return context
}
