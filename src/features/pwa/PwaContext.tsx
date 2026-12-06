import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/useAuth'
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

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { user } = useAuth()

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

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const reloadingRef = useRef(false)
  const userInitiatedUpdateRef = useRef(false)

  // Online/offline listeners
  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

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
    if (!user?.id) {
      return
    }

    const hydrated = hydrateOfflineQueryCache(user.id, queryClient)
    let timerId: number | null = window.setTimeout(() => {
      setOfflineCacheStats(hydrated)
    }, 0)

    const unsubscribe = queryClient.getQueryCache().subscribe(() => {
      if (timerId !== null) window.clearTimeout(timerId)
      timerId = window.setTimeout(() => {
        const stats = saveOfflineQueryCache(user.id, queryClient)
        setOfflineCacheStats(stats)
      }, 600)
    })

    return () => {
      if (timerId !== null) window.clearTimeout(timerId)
      unsubscribe()
    }
  }, [user?.id, queryClient])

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
    setOfflineCacheStats(getOfflineCacheStats(user?.id ?? null))
  }, [user?.id])

  const value = useMemo<PwaContextValue>(
    () => ({
      isOnline,
      isStandalone,
      isIosSafari,
      canInstall: Boolean(deferredPrompt) && !isStandalone,
      swSupported,
      updateAvailable,
      offlineCacheStats: user?.id
        ? offlineCacheStats
        : { entryCount: 0, bytesApprox: 0, savedAt: null },
      promptInstall,
      applyUpdate,
      checkForUpdates,
      clearOfflineCache,
    }),
    [
      isOnline,
      isStandalone,
      isIosSafari,
      deferredPrompt,
      swSupported,
      updateAvailable,
      user?.id,
      offlineCacheStats,
      promptInstall,
      applyUpdate,
      checkForUpdates,
      clearOfflineCache,
    ],
  )

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>
}
