import { createContext, useContext } from 'react'
import type { OfflineCacheStats } from '@/lib/pwa/offlineCache'

export interface PwaContextValue {
  isOnline: boolean
  isStandalone: boolean
  isIosSafari: boolean
  canInstall: boolean
  swSupported: boolean
  updateAvailable: boolean
  offlineCacheStats: OfflineCacheStats
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
  applyUpdate: () => void
  checkForUpdates: () => Promise<boolean>
  clearOfflineCache: () => void
}

export const PwaContext = createContext<PwaContextValue | null>(null)

export function usePwa(): PwaContextValue {
  const ctx = useContext(PwaContext)
  if (!ctx) {
    return {
      isOnline: true,
      isStandalone: false,
      isIosSafari: false,
      canInstall: false,
      swSupported: false,
      updateAvailable: false,
      offlineCacheStats: { entryCount: 0, bytesApprox: 0, savedAt: null },
      promptInstall: async () => 'unavailable',
      applyUpdate: () => undefined,
      checkForUpdates: async () => false,
      clearOfflineCache: () => undefined,
    }
  }
  return ctx
}
