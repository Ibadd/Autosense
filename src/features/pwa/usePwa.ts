import { createContext, useContext } from 'react'
import type { OfflineCacheStats } from '@/lib/pwa/offlineCache'
import type {
  EnqueueOfflineMutationInput,
  FlushSyncQueueResult,
  OfflineMutationItem,
} from '@/lib/pwa/offlineSyncQueue'

export interface PwaContextValue {
  isOnline: boolean
  isStandalone: boolean
  isIosSafari: boolean
  canInstall: boolean
  swSupported: boolean
  updateAvailable: boolean
  offlineCacheStats: OfflineCacheStats
  syncQueue: OfflineMutationItem[]
  pendingSyncCount: number
  failedSyncCount: number
  isSyncing: boolean
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
  applyUpdate: () => void
  checkForUpdates: () => Promise<boolean>
  clearOfflineCache: () => void
  enqueueOfflineMutation: (input: EnqueueOfflineMutationInput) => Promise<OfflineMutationItem>
  syncNow: () => Promise<FlushSyncQueueResult>
  retryQueuedItem: (itemId: string) => Promise<void>
  discardQueuedItem: (itemId: string) => Promise<void>
}

export const PwaContext = createContext<PwaContextValue | null>(null)

const EMPTY_FLUSH_RESULT: FlushSyncQueueResult = {
  syncedCount: 0,
  failedCount: 0,
  remainingCount: 0,
  stoppedOffline: false,
  skippedBecauseInFlight: false,
}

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
      syncQueue: [],
      pendingSyncCount: 0,
      failedSyncCount: 0,
      isSyncing: false,
      promptInstall: async () => 'unavailable',
      applyUpdate: () => undefined,
      checkForUpdates: async () => false,
      clearOfflineCache: () => undefined,
      enqueueOfflineMutation: async () => {
        throw new Error('Offline sync queue is unavailable outside PwaProvider.')
      },
      syncNow: async () => EMPTY_FLUSH_RESULT,
      retryQueuedItem: async () => undefined,
      discardQueuedItem: async () => undefined,
    }
  }
  return ctx
}
