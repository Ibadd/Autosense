import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/useAuth'
import { createMaintenanceRecord } from '@/features/maintenance/api'
import { createOdometerReading } from '@/features/odometer/api'
import { sortOdometerReadingsDescending } from '@/features/odometer/validation'
import { createPartPurchase } from '@/features/part-purchases/api'
import { PwaContext, type PwaContextValue } from '@/features/pwa/usePwa'
import {
  clearAllOfflineCaches,
  detectIosSafari,
  detectStandaloneMode,
  getOfflineCacheStats,
  hydrateOfflineQueryCache,
  saveOfflineQueryCache,
  type OfflineCacheStats,
} from '@/lib/pwa/offlineCache'
import {
  offlineSyncQueue,
  type EnqueueOfflineMutationInput,
  type FlushSyncQueueResult,
  type OfflineMutationItem,
} from '@/lib/pwa/offlineSyncQueue'
import type { MaintenanceRecord, OdometerReading, PartPurchase } from '@/types/domain'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

const EMPTY_FLUSH_RESULT: FlushSyncQueueResult = {
  syncedCount: 0,
  failedCount: 0,
  remainingCount: 0,
  stoppedOffline: false,
  skippedBecauseInFlight: false,
}

function upsertById<T extends { id: string }>(
  existing: T[] | undefined,
  nextItem: T,
  sortFn: (items: T[]) => T[],
): T[] {
  const base = (existing ?? []).filter((item) => item.id !== nextItem.id)
  return sortFn([nextItem, ...base])
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const userId = user?.id ?? null

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [isStandalone, setIsStandalone] = useState<boolean>(() => detectStandaloneMode())
  const isIosSafari = useMemo(() => detectIosSafari(), [])
  const swSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [offlineCacheStats, setOfflineCacheStats] = useState<OfflineCacheStats>({
    entryCount: 0,
    bytesApprox: 0,
    savedAt: null,
  })
  const [syncQueue, setSyncQueue] = useState<OfflineMutationItem[]>([])
  const [isSyncing, setIsSyncing] = useState(false)

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const reloadingRef = useRef(false)
  const userInitiatedUpdateRef = useRef(false)
  const activeUserIdRef = useRef<string | null>(userId)

  useEffect(() => {
    activeUserIdRef.current = userId
  }, [userId])

  const executeQueuedMutation = useCallback(async (item: OfflineMutationItem): Promise<unknown> => {
    if (item.kind === 'odometer_create') {
      return createOdometerReading(item.userId, item.vehicleId, item.payload.values)
    }
    if (item.kind === 'maintenance_record_create') {
      return createMaintenanceRecord(item.userId, item.vehicleId, item.payload.values, null)
    }
    return createPartPurchase(item.userId, item.vehicleId, item.payload.values, null)
  }, [])

  const handleItemSynced = useCallback(
    async (item: OfflineMutationItem, result: unknown) => {
      if (activeUserIdRef.current !== item.userId) return

      if (item.kind === 'odometer_create') {
        const created = result as OdometerReading
        queryClient.setQueryData<OdometerReading[]>(['odometer', item.vehicleId], (prev) =>
          upsertById(prev, created, sortOdometerReadingsDescending),
        )
        await queryClient.invalidateQueries({ queryKey: ['odometer', item.vehicleId] })
        return
      }

      if (item.kind === 'maintenance_record_create') {
        const created = result as MaintenanceRecord
        queryClient.setQueryData<MaintenanceRecord[]>(
          ['maintenance_records', item.vehicleId],
          (prev) =>
            upsertById(prev, created, (items) =>
              [...items].sort((a, b) => {
                if (a.serviceDate !== b.serviceDate) return a.serviceDate < b.serviceDate ? 1 : -1
                return a.createdAt < b.createdAt ? 1 : -1
              }),
            ),
        )
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['maintenance_records', item.vehicleId] }),
          queryClient.invalidateQueries({ queryKey: ['maintenance_schedules', item.vehicleId] }),
          queryClient.invalidateQueries({ queryKey: ['odometer', item.vehicleId] }),
        ])
        return
      }

      const created = result as PartPurchase
      queryClient.setQueryData<PartPurchase[]>(['part_purchases', item.vehicleId], (prev) =>
        upsertById(prev, created, (items) =>
          [...items].sort((a, b) => {
            if (a.purchaseDate !== b.purchaseDate) return a.purchaseDate < b.purchaseDate ? 1 : -1
            return a.createdAt < b.createdAt ? 1 : -1
          }),
        ),
      )
      await queryClient.invalidateQueries({ queryKey: ['part_purchases', item.vehicleId] })
    },
    [queryClient],
  )

  const flushForActiveUser = useCallback(
    async (includeFailed = false): Promise<FlushSyncQueueResult> => {
      const targetUserId = activeUserIdRef.current
      if (!targetUserId) return EMPTY_FLUSH_RESULT
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return {
          ...EMPTY_FLUSH_RESULT,
          stoppedOffline: true,
        }
      }

      if (includeFailed) {
        await offlineSyncQueue.retryAllFailed(targetUserId)
      }

      const pendingItems = (await offlineSyncQueue.list(targetUserId)).filter(
        (item) => item.status !== 'failed',
      )
      if (pendingItems.length === 0) {
        return {
          syncedCount: 0,
          failedCount: 0,
          remainingCount: (await offlineSyncQueue.list(targetUserId)).length,
          stoppedOffline: false,
          skippedBecauseInFlight: false,
        }
      }

      setIsSyncing(true)
      try {
        const result = await offlineSyncQueue.flush(targetUserId, executeQueuedMutation, {
          isOnline: () => (typeof navigator !== 'undefined' ? navigator.onLine : true),
          shouldContinue: () => activeUserIdRef.current === targetUserId,
          onItemSynced: handleItemSynced,
        })
        if (activeUserIdRef.current === targetUserId) {
          const nextQueue = await offlineSyncQueue.list(targetUserId)
          setSyncQueue(nextQueue)
        }
        return result
      } finally {
        if (activeUserIdRef.current === targetUserId) {
          setIsSyncing(offlineSyncQueue.isFlushing(targetUserId))
        } else {
          setIsSyncing(false)
        }
      }
    },
    [executeQueuedMutation, handleItemSynced],
  )

  // Load & subscribe to user-scoped IndexedDB sync queue
  useEffect(() => {
    if (!userId) {
      return
    }

    let isMounted = true

    const refreshQueue = async () => {
      const items = await offlineSyncQueue.list(userId)
      if (!isMounted || activeUserIdRef.current !== userId) return
      setSyncQueue(items)
    }

    void refreshQueue().then(() => {
      if (!isMounted || activeUserIdRef.current !== userId) return
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        void flushForActiveUser(false)
      }
    })

    const unsubscribe = offlineSyncQueue.subscribe((changedUserId) => {
      if (changedUserId === userId) {
        void refreshQueue()
      }
    })

    return () => {
      isMounted = false
      unsubscribe()
    }
  }, [userId, flushForActiveUser])

  // Online/offline + visibility/focus auto-sync listeners
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      void flushForActiveUser(false)
    }
    const handleOffline = () => setIsOnline(false)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        setIsOnline(true)
        void flushForActiveUser(false)
      }
    }
    const handleFocus = () => {
      if (navigator.onLine) {
        setIsOnline(true)
        void flushForActiveUser(false)
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', handleFocus)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('focus', handleFocus)
    }
  }, [flushForActiveUser])

  // Install prompt & standalone listeners
  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      setDeferredPrompt(event as BeforeInstallPromptEvent)
    }

    const handleAppInstalled = () => {
      setDeferredPrompt(null)
      setIsStandalone(true)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  // Register Service Worker in production builds
  useEffect(() => {
    if (!import.meta.env.PROD || !swSupported) return

    let isMounted = true

    const onControllerChange = () => {
      if (!userInitiatedUpdateRef.current || reloadingRef.current) return
      reloadingRef.current = true
      window.location.reload()
    }

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        if (!isMounted) return
        registrationRef.current = registration

        if (registration.waiting) {
          setUpdateAvailable(true)
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing
          if (!installing) return
          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller &&
              isMounted
            ) {
              setUpdateAvailable(true)
            }
          })
        })
      })
      .catch(() => {
        // Service Worker registration failure must never disrupt app usage
      })

    return () => {
      isMounted = false
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
    }
  }, [swSupported])

  // Hydrate & persist user-scoped offline query cache
  useEffect(() => {
    if (!userId) {
      return
    }

    const hydrated = hydrateOfflineQueryCache(userId, queryClient)
    let timerId: number | null = window.setTimeout(() => {
      setOfflineCacheStats(hydrated)
    }, 0)

    const unsubscribe = queryClient.getQueryCache().subscribe(() => {
      if (timerId !== null) window.clearTimeout(timerId)
      timerId = window.setTimeout(() => {
        const stats = saveOfflineQueryCache(userId, queryClient)
        setOfflineCacheStats(stats)
      }, 600)
    })

    return () => {
      if (timerId !== null) window.clearTimeout(timerId)
      unsubscribe()
    }
  }, [userId, queryClient])

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable'
    try {
      await deferredPrompt.prompt()
      const choice = await deferredPrompt.userChoice
      setDeferredPrompt(null)
      if (choice.outcome === 'accepted') {
        setIsStandalone(true)
      }
      return choice.outcome
    } catch {
      return 'unavailable'
    }
  }, [deferredPrompt])

  const applyUpdate = useCallback(() => {
    const waiting = registrationRef.current?.waiting
    if (waiting) {
      userInitiatedUpdateRef.current = true
      waiting.postMessage({ type: 'SKIP_WAITING' })
    } else {
      window.location.reload()
    }
  }, [])

  const checkForUpdates = useCallback(async (): Promise<boolean> => {
    if (!registrationRef.current) return false
    try {
      await registrationRef.current.update()
      const hasWaiting = Boolean(registrationRef.current.waiting)
      if (hasWaiting) setUpdateAvailable(true)
      return hasWaiting
    } catch {
      return false
    }
  }, [])

  const clearOfflineCache = useCallback(() => {
    clearAllOfflineCaches()
    setOfflineCacheStats(getOfflineCacheStats(userId))
  }, [userId])

  const enqueueOfflineMutation = useCallback(
    async (input: EnqueueOfflineMutationInput): Promise<OfflineMutationItem> => {
      const { item } = await offlineSyncQueue.enqueue(input)
      if (activeUserIdRef.current === input.userId) {
        const nextItems = await offlineSyncQueue.list(input.userId)
        setSyncQueue(nextItems)
      }
      return item
    },
    [],
  )

  const syncNow = useCallback(async (): Promise<FlushSyncQueueResult> => {
    return flushForActiveUser(true)
  }, [flushForActiveUser])

  const retryQueuedItem = useCallback(
    async (itemId: string): Promise<void> => {
      const targetUserId = activeUserIdRef.current
      if (!targetUserId) return
      const reset = await offlineSyncQueue.retryItem(targetUserId, itemId)
      if (reset) {
        await flushForActiveUser(false)
      }
    },
    [flushForActiveUser],
  )

  const discardQueuedItem = useCallback(async (itemId: string): Promise<void> => {
    const targetUserId = activeUserIdRef.current
    if (!targetUserId) return
    await offlineSyncQueue.discardItem(targetUserId, itemId)
  }, [])

  const scopedSyncQueue = useMemo(() => (userId ? syncQueue : []), [userId, syncQueue])
  const pendingSyncCount = useMemo(
    () => scopedSyncQueue.filter((item) => item.status !== 'failed').length,
    [scopedSyncQueue],
  )
  const failedSyncCount = useMemo(
    () => scopedSyncQueue.filter((item) => item.status === 'failed').length,
    [scopedSyncQueue],
  )

  const value = useMemo<PwaContextValue>(
    () => ({
      isOnline,
      isStandalone,
      isIosSafari,
      canInstall: Boolean(deferredPrompt) && !isStandalone,
      swSupported,
      updateAvailable,
      offlineCacheStats: userId
        ? offlineCacheStats
        : { entryCount: 0, bytesApprox: 0, savedAt: null },
      syncQueue: scopedSyncQueue,
      pendingSyncCount,
      failedSyncCount,
      isSyncing: Boolean(userId && isSyncing),
      promptInstall,
      applyUpdate,
      checkForUpdates,
      clearOfflineCache,
      enqueueOfflineMutation,
      syncNow,
      retryQueuedItem,
      discardQueuedItem,
    }),
    [
      isOnline,
      isStandalone,
      isIosSafari,
      deferredPrompt,
      swSupported,
      updateAvailable,
      userId,
      offlineCacheStats,
      scopedSyncQueue,
      pendingSyncCount,
      failedSyncCount,
      isSyncing,
      promptInstall,
      applyUpdate,
      checkForUpdates,
      clearOfflineCache,
      enqueueOfflineMutation,
      syncNow,
      retryQueuedItem,
      discardQueuedItem,
    ],
  )

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>
}
