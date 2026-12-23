import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearAllOfflineCaches,
  getOfflineCacheStats,
  hydrateOfflineQueryCache,
  isCacheableQueryKey,
  OFFLINE_CACHE_TTL_MS,
  saveOfflineQueryCache,
} from '@/lib/pwa/offlineCache'

describe('PWA user-scoped offline query cache', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('allowlists only safe vehicle/maintenance read query keys', () => {
    expect(isCacheableQueryKey(['vehicles'])).toBe(true)
    expect(isCacheableQueryKey(['odometer', 'v-1'])).toBe(true)
    expect(isCacheableQueryKey(['maintenance_schedules', 'v-1'])).toBe(true)
    expect(isCacheableQueryKey(['part_purchases', 'v-1'])).toBe(true)
    expect(isCacheableQueryKey(['diagnostic_sessions', 'v-1'])).toBe(true)
    expect(isCacheableQueryKey(['receipt_signed_url', 'secret'])).toBe(false)
    expect(isCacheableQueryKey(['auth_token'])).toBe(false)
    expect(isCacheableQueryKey([])).toBe(false)
  })

  it('persists and hydrates queries strictly isolated by userId', () => {
    const writer = new QueryClient()
    writer.setQueryData(['vehicles'], [{ id: 'v-1', make: 'Honda' }])
    writer.setQueryData(['auth_secret'], { token: 'do-not-cache' })

    const saved = saveOfflineQueryCache('user-a', writer, 1_000_000)
    expect(saved.entryCount).toBe(1)

    // User B must never read User A's offline data
    const readerB = new QueryClient()
    const hydratedB = hydrateOfflineQueryCache('user-b', readerB, 1_000_500)
    expect(hydratedB.entryCount).toBe(0)
    expect(readerB.getQueryData(['vehicles'])).toBeUndefined()

    // User A gets cached vehicles back
    const readerA = new QueryClient()
    const hydratedA = hydrateOfflineQueryCache('user-a', readerA, 1_000_500)
    expect(hydratedA.entryCount).toBe(1)
    expect(readerA.getQueryData(['vehicles'])).toEqual([{ id: 'v-1', make: 'Honda' }])
    expect(readerA.getQueryData(['auth_secret'])).toBeUndefined()
  })

  it('drops expired caches past TTL and safely recovers from corrupted JSON', () => {
    const writer = new QueryClient()
    writer.setQueryData(['vehicles'], [{ id: 'v-1' }])
    saveOfflineQueryCache('user-a', writer, 1_000_000)

    const reader = new QueryClient()
    const expired = hydrateOfflineQueryCache(
      'user-a',
      reader,
      1_000_000 + OFFLINE_CACHE_TTL_MS + 1,
    )
    expect(expired.entryCount).toBe(0)
    expect(getOfflineCacheStats('user-a').entryCount).toBe(0)

    // Malformed storage value should not throw and should be purged
    window.localStorage.setItem('autosense:offline-cache:v1:user-a', '{bad json')
    const malformed = hydrateOfflineQueryCache('user-a', reader, 2_000_000)
    expect(malformed.entryCount).toBe(0)
    expect(window.localStorage.getItem('autosense:offline-cache:v1:user-a')).toBeNull()
  })

  it('clears all user offline caches on sign out', () => {
    const qc = new QueryClient()
    qc.setQueryData(['vehicles'], [{ id: 'v-1' }])
    saveOfflineQueryCache('user-a', qc, 1_000_000)
    saveOfflineQueryCache('user-b', qc, 1_000_000)

    clearAllOfflineCaches()
    expect(getOfflineCacheStats('user-a').entryCount).toBe(0)
    expect(getOfflineCacheStats('user-b').entryCount).toBe(0)
  })
})
