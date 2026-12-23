import type { QueryClient, QueryKey } from '@tanstack/react-query'

const STORAGE_PREFIX = 'autosense:offline-cache:v1:'
export const OFFLINE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days
export const OFFLINE_CACHE_MAX_CHARS = 2_000_000 // ~2 MB cap

const ALLOWED_QUERY_ROOTS = new Set([
  'vehicles',
  'maintenance_schedules',
  'maintenance_records',
  'part_purchases',
  'odometer',
  'odometer_readings',
  'user_profile',
  'obd_import_sessions',
  'maintenance_templates',
  'diagnostic_sessions',
])

export interface OfflineCacheEntry {
  queryKey: QueryKey
  data: unknown
  dataUpdatedAt: number
}

interface OfflineCacheEnvelope {
  version: 1
  userId: string
  savedAt: number
  entries: OfflineCacheEntry[]
}

export interface OfflineCacheStats {
  entryCount: number
  bytesApprox: number
  savedAt: number | null
}

function storageKeyForUser(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`
}

export function isCacheableQueryKey(queryKey: QueryKey): boolean {
  if (!Array.isArray(queryKey) || queryKey.length === 0) return false
  const root = queryKey[0]
  return typeof root === 'string' && ALLOWED_QUERY_ROOTS.has(root)
}

export function saveOfflineQueryCache(
  userId: string,
  queryClient: QueryClient,
  nowMs = Date.now(),
): OfflineCacheStats {
  if (typeof window === 'undefined' || !userId) {
    return { entryCount: 0, bytesApprox: 0, savedAt: null }
  }

  const queries = queryClient.getQueryCache().getAll()
  const entries: OfflineCacheEntry[] = []

  for (const query of queries) {
    if (query.state.status !== 'success') continue
    if (query.state.data === undefined) continue
    if (!isCacheableQueryKey(query.queryKey)) continue

    entries.push({
      queryKey: query.queryKey,
      data: query.state.data,
      dataUpdatedAt: query.state.dataUpdatedAt || nowMs,
    })
  }

  const envelope: OfflineCacheEnvelope = {
    version: 1,
    userId,
    savedAt: nowMs,
    entries,
  }

  try {
    let serialized = JSON.stringify(envelope)
    // If oversized (e.g., many heavy OBD sessions), drop largest entries first to stay under quota
    if (serialized.length > OFFLINE_CACHE_MAX_CHARS) {
      const compactEntries = entries.filter((entry) => entry.queryKey[0] !== 'obd_import_sessions')
      envelope.entries = compactEntries
      serialized = JSON.stringify(envelope)
    }
    if (serialized.length <= OFFLINE_CACHE_MAX_CHARS) {
      window.localStorage.setItem(storageKeyForUser(userId), serialized)
      return {
        entryCount: envelope.entries.length,
        bytesApprox: serialized.length,
        savedAt: nowMs,
      }
    }
  } catch {
    // Ignore storage quota / private-browsing errors gracefully
  }

  return { entryCount: 0, bytesApprox: 0, savedAt: null }
}

export function hydrateOfflineQueryCache(
  userId: string,
  queryClient: QueryClient,
  nowMs = Date.now(),
): OfflineCacheStats {
  if (typeof window === 'undefined' || !userId) {
    return { entryCount: 0, bytesApprox: 0, savedAt: null }
  }

  try {
    const raw = window.localStorage.getItem(storageKeyForUser(userId))
    if (!raw) return { entryCount: 0, bytesApprox: 0, savedAt: null }

    const parsed = JSON.parse(raw) as Partial<OfflineCacheEnvelope> | null
    if (
      !parsed ||
      parsed.version !== 1 ||
      parsed.userId !== userId ||
      typeof parsed.savedAt !== 'number' ||
      !Array.isArray(parsed.entries)
    ) {
      window.localStorage.removeItem(storageKeyForUser(userId))
      return { entryCount: 0, bytesApprox: 0, savedAt: null }
    }

    if (nowMs - parsed.savedAt > OFFLINE_CACHE_TTL_MS) {
      window.localStorage.removeItem(storageKeyForUser(userId))
      return { entryCount: 0, bytesApprox: 0, savedAt: null }
    }

    let hydratedCount = 0
    for (const entry of parsed.entries) {
      if (!entry || !isCacheableQueryKey(entry.queryKey)) continue
      const existing = queryClient.getQueryState(entry.queryKey)
      if (existing?.dataUpdatedAt && existing.dataUpdatedAt >= entry.dataUpdatedAt) {
        hydratedCount += 1
        continue
      }
      queryClient.setQueryData(entry.queryKey, entry.data, {
        updatedAt: entry.dataUpdatedAt,
      })
      hydratedCount += 1
    }

    return {
      entryCount: hydratedCount,
      bytesApprox: raw.length,
      savedAt: parsed.savedAt,
    }
  } catch {
    try {
      window.localStorage.removeItem(storageKeyForUser(userId))
    } catch {
      // Ignore cleanup error
    }
    return { entryCount: 0, bytesApprox: 0, savedAt: null }
  }
}

export function getOfflineCacheStats(userId: string | null): OfflineCacheStats {
  if (typeof window === 'undefined' || !userId) {
    return { entryCount: 0, bytesApprox: 0, savedAt: null }
  }
  try {
    const raw = window.localStorage.getItem(storageKeyForUser(userId))
    if (!raw) return { entryCount: 0, bytesApprox: 0, savedAt: null }
    const parsed = JSON.parse(raw) as Partial<OfflineCacheEnvelope> | null
    if (
      !parsed ||
      parsed.version !== 1 ||
      parsed.userId !== userId ||
      typeof parsed.savedAt !== 'number' ||
      !Array.isArray(parsed.entries)
    ) {
      return { entryCount: 0, bytesApprox: 0, savedAt: null }
    }
    return {
      entryCount: parsed.entries.length,
      bytesApprox: raw.length,
      savedAt: parsed.savedAt,
    }
  } catch {
    return { entryCount: 0, bytesApprox: 0, savedAt: null }
  }
}

export function clearAllOfflineCaches(): void {
  if (typeof window === 'undefined') return
  try {
    const keysToRemove: string[] = []
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (key && key.startsWith(STORAGE_PREFIX)) {
        keysToRemove.push(key)
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key)
    }
  } catch {
    // Ignore storage access errors
  }
}

export function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  const matchStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  return Boolean(matchStandalone || nav.standalone)
}

export function detectIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  const isIos = /iPad|iPhone|iPod/.test(ua)
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)
  return isIos && isSafari
}
