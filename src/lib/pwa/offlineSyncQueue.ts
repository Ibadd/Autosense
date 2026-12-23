import type { MaintenanceRecordFormValues } from '@/features/maintenance/schemas'
import { sortOdometerReadingsDescending, type OdometerFormValues } from '@/features/odometer/validation'
import type { PartPurchaseFormValues } from '@/features/part-purchases/schemas'
import { getErrorMessage } from '@/lib/errors'
import type {
  MaintenanceRecord,
  OdometerReading,
  OfflineMutationStatus,
  PartPurchase,
} from '@/types/domain'

export const SYNC_QUEUE_DB_NAME = 'autosense-offline-sync-v1'
export const SYNC_QUEUE_STORE_NAME = 'sync_queue'
export const SYNC_QUEUE_DB_VERSION = 1
export const PENDING_ID_PREFIX = 'offline-pending:'
export const MAX_SYNC_ATTEMPTS = 3
const DEDUPE_WINDOW_MS = 10_000

export type OfflineMutationKind =
  | 'odometer_create'
  | 'maintenance_record_create'
  | 'part_purchase_create'

export interface OdometerCreateMutationPayload {
  values: OdometerFormValues
}

export interface MaintenanceRecordCreateMutationPayload {
  values: MaintenanceRecordFormValues
}

export interface PartPurchaseCreateMutationPayload {
  values: PartPurchaseFormValues
}

interface OfflineMutationBase {
  id: string
  idempotencyKey: string
  fingerprint: string
  userId: string
  vehicleId: string
  status: OfflineMutationStatus
  createdAt: string
  sequence: number
  attempts: number
  lastError: string | null
  summaryLabel: string
}

export type OfflineMutationItem =
  | (OfflineMutationBase & {
      kind: 'odometer_create'
      payload: OdometerCreateMutationPayload
    })
  | (OfflineMutationBase & {
      kind: 'maintenance_record_create'
      payload: MaintenanceRecordCreateMutationPayload
    })
  | (OfflineMutationBase & {
      kind: 'part_purchase_create'
      payload: PartPurchaseCreateMutationPayload
    })

export type EnqueueOfflineMutationInput =
  | {
      userId: string
      vehicleId: string
      kind: 'odometer_create'
      payload: OdometerCreateMutationPayload
      summaryLabel: string
      idempotencyKey?: string
    }
  | {
      userId: string
      vehicleId: string
      kind: 'maintenance_record_create'
      payload: MaintenanceRecordCreateMutationPayload
      summaryLabel: string
      idempotencyKey?: string
    }
  | {
      userId: string
      vehicleId: string
      kind: 'part_purchase_create'
      payload: PartPurchaseCreateMutationPayload
      summaryLabel: string
      idempotencyKey?: string
    }

export interface SyncQueueStorage {
  getAllByUser(userId: string): Promise<OfflineMutationItem[]>
  getById(id: string): Promise<OfflineMutationItem | null>
  put(item: OfflineMutationItem): Promise<void>
  delete(id: string): Promise<void>
  clearByUser(userId: string): Promise<void>
  clearAll(): Promise<void>
}

export interface FlushSyncQueueResult {
  syncedCount: number
  failedCount: number
  remainingCount: number
  stoppedOffline: boolean
  skippedBecauseInFlight: boolean
}

export interface FlushSyncQueueOptions {
  isOnline?: () => boolean
  shouldContinue?: () => boolean
  onItemSynced?: (item: OfflineMutationItem, result: unknown) => Promise<void> | void
}

export type SyncQueueExecutor = (item: OfflineMutationItem) => Promise<unknown>

type QueueListener = (userId: string) => void

function generateClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `q-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function stableSerialize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableSerialize(entry)).join(',')}]`
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b),
  )
  return `{${entries
    .map(([key, entryValue]) => `${JSON.stringify(key)}:${stableSerialize(entryValue)}`)
    .join(',')}}`
}

export function computeMutationFingerprint(
  userId: string,
  vehicleId: string,
  kind: OfflineMutationKind,
  payload: unknown,
): string {
  return `${userId}|${vehicleId}|${kind}|${stableSerialize(payload)}`
}

export function isPendingOfflineId(id: string): boolean {
  return id.startsWith(PENDING_ID_PREFIX)
}

export function isOfflineOrNetworkError(error: unknown, onlineHint?: boolean): boolean {
  if (onlineHint === false) return true
  if (onlineHint === undefined && typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true
  }

  const message = getErrorMessage(error, '').toLowerCase()
  if (
    /failed to fetch|networkerror|network request failed|load failed|err_internet_disconnected|internet connection appears to be offline|fetch failed|net::err_|offline/.test(
      message,
    )
  ) {
    return true
  }

  if (error instanceof TypeError && /fetch|network|load/i.test(error.message)) {
    return true
  }

  return false
}

const PERMANENT_ERROR_CODES = new Set([
  '22P02', // invalid_text_representation
  '23502', // not_null_violation
  '23503', // foreign_key_violation
  '23505', // unique_violation
  '23514', // check_violation
  '42501', // insufficient_privilege / RLS
  'PGRST116',
  'PGRST204',
  'PGRST301',
])

export function isPermanentSyncError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null) {
    const candidate = error as { code?: unknown; status?: unknown; statusCode?: unknown }
    if (typeof candidate.code === 'string' && PERMANENT_ERROR_CODES.has(candidate.code)) {
      return true
    }
    const status =
      typeof candidate.status === 'number'
        ? candidate.status
        : typeof candidate.statusCode === 'number'
          ? candidate.statusCode
          : null
    if (status !== null && status >= 400 && status < 500 && status !== 408 && status !== 429) {
      return true
    }
  }

  const message = getErrorMessage(error, '').toLowerCase()
  return /row-level security|violates|invalid input syntax|permission denied|jwt expired|unauthorized|forbidden/.test(
    message,
  )
}

function sortItemsFifo(items: OfflineMutationItem[]): OfflineMutationItem[] {
  return [...items].sort((a, b) => {
    if (a.sequence !== b.sequence) return a.sequence - b.sequence
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1
    return a.id.localeCompare(b.id)
  })
}

export function createMemorySyncQueueStorage(): SyncQueueStorage {
  const store = new Map<string, OfflineMutationItem>()

  return {
    async getAllByUser(userId) {
      const result: OfflineMutationItem[] = []
      for (const item of store.values()) {
        if (item.userId === userId) {
          result.push({ ...item })
        }
      }
      return sortItemsFifo(result)
    },
    async getById(id) {
      const found = store.get(id)
      return found ? { ...found } : null
    },
    async put(item) {
      store.set(item.id, { ...item })
    },
    async delete(id) {
      store.delete(id)
    },
    async clearByUser(userId) {
      for (const [id, item] of store.entries()) {
        if (item.userId === userId) {
          store.delete(id)
        }
      }
    },
    async clearAll() {
      store.clear()
    },
  }
}

export function createIndexedDbSyncQueueStorage(
  dbName = SYNC_QUEUE_DB_NAME,
): SyncQueueStorage {
  let dbPromise: Promise<IDBDatabase> | null = null

  const openDb = (): Promise<IDBDatabase> => {
    if (dbPromise) return dbPromise
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is unavailable in this environment.'))
        return
      }
      const request = indexedDB.open(dbName, SYNC_QUEUE_DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(SYNC_QUEUE_STORE_NAME)) {
          const objectStore = db.createObjectStore(SYNC_QUEUE_STORE_NAME, { keyPath: 'id' })
          objectStore.createIndex('by_userId', 'userId', { unique: false })
        }
      }
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => {
          db.close()
          dbPromise = null
        }
        resolve(db)
      }
      request.onerror = () => {
        dbPromise = null
        reject(request.error ?? new Error('Failed to open offline sync queue database.'))
      }
      request.onblocked = () => {
        dbPromise = null
        reject(new Error('Offline sync queue database upgrade blocked.'))
      }
    })
    return dbPromise
  }

  const runTransaction = async <T>(
    mode: IDBTransactionMode,
    executor: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const db = await openDb()
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(SYNC_QUEUE_STORE_NAME, mode)
      const store = tx.objectStore(SYNC_QUEUE_STORE_NAME)
      const request = executor(store)

      let resultValue: T
      request.onsuccess = () => {
        resultValue = request.result
      }
      request.onerror = () => {
        reject(request.error ?? new Error('IndexedDB request failed.'))
      }
      tx.oncomplete = () => {
        resolve(resultValue)
      }
      tx.onerror = () => {
        reject(tx.error ?? new Error('IndexedDB transaction failed.'))
      }
      tx.onabort = () => {
        reject(tx.error ?? new Error('IndexedDB transaction aborted.'))
      }
    })
  }

  return {
    async getAllByUser(userId) {
      const rows = await runTransaction<OfflineMutationItem[]>('readonly', (store) => {
        const index = store.index('by_userId')
        return index.getAll(IDBKeyRange.only(userId)) as IDBRequest<OfflineMutationItem[]>
      })
      return sortItemsFifo((rows ?? []).filter((item) => item && item.userId === userId))
    },
    async getById(id) {
      const row = await runTransaction<OfflineMutationItem | undefined>('readonly', (store) =>
        store.get(id) as IDBRequest<OfflineMutationItem | undefined>,
      )
      return row ?? null
    },
    async put(item) {
      await runTransaction('readwrite', (store) => store.put(item))
    },
    async delete(id) {
      await runTransaction('readwrite', (store) => store.delete(id))
    },
    async clearByUser(userId) {
      const items = await this.getAllByUser(userId)
      if (items.length === 0) return
      const db = await openDb()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(SYNC_QUEUE_STORE_NAME, 'readwrite')
        const store = tx.objectStore(SYNC_QUEUE_STORE_NAME)
        for (const item of items) {
          store.delete(item.id)
        }
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error ?? new Error('Failed to clear user sync queue.'))
        tx.onabort = () => reject(tx.error ?? new Error('Clearing user sync queue aborted.'))
      })
    },
    async clearAll() {
      await runTransaction('readwrite', (store) => store.clear())
    },
  }
}

function createDefaultStorage(): SyncQueueStorage {
  if (typeof indexedDB !== 'undefined') {
    const idbStorage = createIndexedDbSyncQueueStorage()
    const fallback = createMemorySyncQueueStorage()
    let useFallback = false

    const withFallback = async <T>(
      primaryOp: () => Promise<T>,
      fallbackOp: () => Promise<T>,
    ): Promise<T> => {
      if (useFallback) return fallbackOp()
      try {
        return await primaryOp()
      } catch {
        useFallback = true
        return fallbackOp()
      }
    }

    return {
      getAllByUser: (userId) =>
        withFallback(
          () => idbStorage.getAllByUser(userId),
          () => fallback.getAllByUser(userId),
        ),
      getById: (id) =>
        withFallback(
          () => idbStorage.getById(id),
          () => fallback.getById(id),
        ),
      put: (item) =>
        withFallback(
          () => idbStorage.put(item),
          () => fallback.put(item),
        ),
      delete: (id) =>
        withFallback(
          () => idbStorage.delete(id),
          () => fallback.delete(id),
        ),
      clearByUser: (userId) =>
        withFallback(
          () => idbStorage.clearByUser(userId),
          () => fallback.clearByUser(userId),
        ),
      clearAll: () =>
        withFallback(
          () => idbStorage.clearAll(),
          () => fallback.clearAll(),
        ),
    }
  }
  return createMemorySyncQueueStorage()
}

export interface OfflineSyncQueueEngine {
  list(userId: string): Promise<OfflineMutationItem[]>
  enqueue(
    input: EnqueueOfflineMutationInput,
    nowMs?: number,
  ): Promise<{ item: OfflineMutationItem; deduplicated: boolean }>
  flush(
    userId: string,
    executor: SyncQueueExecutor,
    options?: FlushSyncQueueOptions,
  ): Promise<FlushSyncQueueResult>
  retryItem(userId: string, itemId: string): Promise<boolean>
  retryAllFailed(userId: string): Promise<number>
  discardItem(userId: string, itemId: string): Promise<boolean>
  clearUser(userId: string): Promise<void>
  clearAll(): Promise<void>
  isFlushing(userId: string): boolean
  subscribe(listener: QueueListener): () => void
}

export function createOfflineSyncQueueEngine(
  storage: SyncQueueStorage = createDefaultStorage(),
): OfflineSyncQueueEngine {
  let sequenceCounter = 0
  const inFlightFlushes = new Map<string, Promise<FlushSyncQueueResult>>()
  const inFlightItemIds = new Set<string>()
  const listeners = new Set<QueueListener>()

  const notify = (userId: string) => {
    for (const listener of listeners) {
      listener(userId)
    }
  }

  const list = async (userId: string): Promise<OfflineMutationItem[]> => {
    if (!userId) return []
    const items = await storage.getAllByUser(userId)
    return sortItemsFifo(items.filter((item) => item.userId === userId))
  }

  const enqueue = async (
    input: EnqueueOfflineMutationInput,
    nowMs = Date.now(),
  ): Promise<{ item: OfflineMutationItem; deduplicated: boolean }> => {
    if (!input.userId) {
      throw new Error('Cannot enqueue offline mutation without an authenticated userId.')
    }

    const existing = await list(input.userId)
    const fingerprint = computeMutationFingerprint(
      input.userId,
      input.vehicleId,
      input.kind,
      input.payload,
    )

    const duplicate = existing.find((item) => {
      if (input.idempotencyKey && item.idempotencyKey === input.idempotencyKey) {
        return true
      }
      if (item.status === 'failed') return false
      if (item.fingerprint !== fingerprint) return false
      const ageMs = Math.abs(nowMs - Date.parse(item.createdAt))
      return Number.isFinite(ageMs) && ageMs <= DEDUPE_WINDOW_MS
    })

    if (duplicate) {
      return { item: duplicate, deduplicated: true }
    }

    const maxSequence = existing.reduce((max, item) => Math.max(max, item.sequence), 0)
    sequenceCounter = Math.max(sequenceCounter, maxSequence) + 1

    const id = generateClientId()
    const base: OfflineMutationBase = {
      id,
      idempotencyKey: input.idempotencyKey ?? id,
      fingerprint,
      userId: input.userId,
      vehicleId: input.vehicleId,
      status: 'pending',
      createdAt: new Date(nowMs).toISOString(),
      sequence: sequenceCounter,
      attempts: 0,
      lastError: null,
      summaryLabel: input.summaryLabel,
    }

    const item: OfflineMutationItem =
      input.kind === 'odometer_create'
        ? { ...base, kind: 'odometer_create', payload: input.payload }
        : input.kind === 'maintenance_record_create'
          ? { ...base, kind: 'maintenance_record_create', payload: input.payload }
          : { ...base, kind: 'part_purchase_create', payload: input.payload }

    await storage.put(item)
    notify(input.userId)
    return { item, deduplicated: false }
  }

  const flush = async (
    userId: string,
    executor: SyncQueueExecutor,
    options?: FlushSyncQueueOptions,
  ): Promise<FlushSyncQueueResult> => {
    if (!userId) {
      return {
        syncedCount: 0,
        failedCount: 0,
        remainingCount: 0,
        stoppedOffline: false,
        skippedBecauseInFlight: false,
      }
    }

    const existingPromise = inFlightFlushes.get(userId)
    if (existingPromise) {
      const result = await existingPromise
      return { ...result, skippedBecauseInFlight: true }
    }

    const isOnlineCheck =
      options?.isOnline ?? (() => (typeof navigator !== 'undefined' ? navigator.onLine : true))

    if (!isOnlineCheck()) {
      const items = await list(userId)
      return {
        syncedCount: 0,
        failedCount: 0,
        remainingCount: items.length,
        stoppedOffline: true,
        skippedBecauseInFlight: false,
      }
    }

    const runPromise = (async (): Promise<FlushSyncQueueResult> => {
      let syncedCount = 0
      let failedCount = 0
      let stoppedOffline = false

      const initialItems = await list(userId)
      for (const candidate of initialItems) {
        if (options?.shouldContinue && !options.shouldContinue()) {
          break
        }
        if (!isOnlineCheck()) {
          stoppedOffline = true
          break
        }

        // Re-read item to ensure it still exists, belongs to userId, and isn't failed or in-flight
        const current = await storage.getById(candidate.id)
        if (!current || current.userId !== userId) continue
        if (current.status === 'failed') continue
        if (inFlightItemIds.has(current.id)) continue

        inFlightItemIds.add(current.id)
        try {
          const syncingItem: OfflineMutationItem = {
            ...current,
            status: 'syncing',
            lastError: null,
          }
          await storage.put(syncingItem)
          notify(userId)

          const result = await executor(syncingItem)

          await storage.delete(current.id)
          syncedCount += 1

          if (options?.onItemSynced) {
            await options.onItemSynced(syncingItem, result)
          }
          notify(userId)
        } catch (err) {
          const nextAttempts = current.attempts + 1
          const errorMessage = getErrorMessage(err, 'Failed to sync offline item.')
          const networkFailure = isOfflineOrNetworkError(err, isOnlineCheck())

          if (networkFailure) {
            await storage.put({
              ...current,
              status: 'pending',
              attempts: nextAttempts,
              lastError: errorMessage,
            })
            stoppedOffline = true
            notify(userId)
            break
          }

          const permanent = isPermanentSyncError(err) || nextAttempts >= MAX_SYNC_ATTEMPTS
          await storage.put({
            ...current,
            status: permanent ? 'failed' : 'pending',
            attempts: nextAttempts,
            lastError: errorMessage,
          })
          if (permanent) {
            failedCount += 1
          }
          notify(userId)
        } finally {
          inFlightItemIds.delete(current.id)
        }
      }

      const remaining = await list(userId)
      return {
        syncedCount,
        failedCount,
        remainingCount: remaining.length,
        stoppedOffline,
        skippedBecauseInFlight: false,
      }
    })()

    inFlightFlushes.set(userId, runPromise)
    try {
      return await runPromise
    } finally {
      inFlightFlushes.delete(userId)
    }
  }

  const retryItem = async (userId: string, itemId: string): Promise<boolean> => {
    if (!userId || !itemId || inFlightItemIds.has(itemId)) return false
    const existing = await storage.getById(itemId)
    if (!existing || existing.userId !== userId) return false

    await storage.put({
      ...existing,
      status: 'pending',
      attempts: 0,
      lastError: null,
    })
    notify(userId)
    return true
  }

  const retryAllFailed = async (userId: string): Promise<number> => {
    if (!userId) return 0
    const items = await list(userId)
    let resetCount = 0
    for (const item of items) {
      if (item.status === 'failed' && !inFlightItemIds.has(item.id)) {
        await storage.put({
          ...item,
          status: 'pending',
          attempts: 0,
          lastError: null,
        })
        resetCount += 1
      }
    }
    if (resetCount > 0) {
      notify(userId)
    }
    return resetCount
  }

  const discardItem = async (userId: string, itemId: string): Promise<boolean> => {
    if (!userId || !itemId || inFlightItemIds.has(itemId)) return false
    const existing = await storage.getById(itemId)
    if (!existing || existing.userId !== userId) return false

    await storage.delete(itemId)
    notify(userId)
    return true
  }

  const clearUser = async (userId: string): Promise<void> => {
    if (!userId) return
    await storage.clearByUser(userId)
    notify(userId)
  }

  const clearAll = async (): Promise<void> => {
    await storage.clearAll()
  }

  const isFlushing = (userId: string): boolean => inFlightFlushes.has(userId)

  const subscribe = (listener: QueueListener): (() => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  return {
    list,
    enqueue,
    flush,
    retryItem,
    retryAllFailed,
    discardItem,
    clearUser,
    clearAll,
    isFlushing,
    subscribe,
  }
}

export const offlineSyncQueue = createOfflineSyncQueueEngine()

export function mergePendingOdometerReadings(
  serverReadings: OdometerReading[] | undefined,
  queueItems: OfflineMutationItem[],
  vehicleId: string | null,
): OdometerReading[] | undefined {
  if (!vehicleId) return serverReadings

  const pendingReadings: OdometerReading[] = []
  for (const item of queueItems) {
    if (item.vehicleId !== vehicleId) continue
    if (item.kind === 'odometer_create') {
      pendingReadings.push({
        id: `${PENDING_ID_PREFIX}${item.id}`,
        ownerId: item.userId,
        vehicleId: item.vehicleId,
        maintenanceRecordId: null,
        readingDate: item.payload.values.readingDate,
        odometerKm: item.payload.values.odometerKm,
        source: 'manual',
        notes: item.payload.values.notes ?? null,
        createdAt: item.createdAt,
        pendingSyncStatus: item.status,
        offlineMutationId: item.id,
      })
    } else if (
      item.kind === 'maintenance_record_create' &&
      item.payload.values.syncOdometer &&
      item.payload.values.odometerKm !== null &&
      item.payload.values.odometerKm !== undefined
    ) {
      pendingReadings.push({
        id: `${PENDING_ID_PREFIX}${item.id}:odo`,
        ownerId: item.userId,
        vehicleId: item.vehicleId,
        maintenanceRecordId: `${PENDING_ID_PREFIX}${item.id}`,
        readingDate: item.payload.values.serviceDate,
        odometerKm: item.payload.values.odometerKm,
        source: 'service_record',
        notes: `Logged with service: ${item.payload.values.title}`,
        createdAt: item.createdAt,
        pendingSyncStatus: item.status,
        offlineMutationId: item.id,
      })
    }
  }

  if (pendingReadings.length === 0) {
    return serverReadings
  }

  return sortOdometerReadingsDescending([...pendingReadings, ...(serverReadings ?? [])])
}

export function mergePendingMaintenanceRecords(
  serverRecords: MaintenanceRecord[] | undefined,
  queueItems: OfflineMutationItem[],
  vehicleId: string | null,
): MaintenanceRecord[] | undefined {
  if (!vehicleId) return serverRecords

  const pendingRecords: MaintenanceRecord[] = []
  for (const item of queueItems) {
    if (item.vehicleId !== vehicleId || item.kind !== 'maintenance_record_create') continue
    const v = item.payload.values
    pendingRecords.push({
      id: `${PENDING_ID_PREFIX}${item.id}`,
      ownerId: item.userId,
      vehicleId: item.vehicleId,
      maintenanceScheduleId: v.maintenanceScheduleId ?? null,
      serviceDate: v.serviceDate,
      odometerKm: v.odometerKm ?? null,
      title: v.title,
      category: v.category ?? null,
      description: v.description ?? null,
      workshopName: v.workshopName ?? null,
      costAmount: v.costAmount ?? null,
      currencyCode: v.costAmount !== null ? (v.currencyCode ?? 'USD') : (v.currencyCode ?? null),
      isCompleted: v.isCompleted,
      receiptPath: null,
      notes: v.notes ?? null,
      createdAt: item.createdAt,
      updatedAt: item.createdAt,
      pendingSyncStatus: item.status,
      offlineMutationId: item.id,
    })
  }

  if (pendingRecords.length === 0) {
    return serverRecords
  }

  return [...pendingRecords, ...(serverRecords ?? [])].sort((a, b) => {
    if (a.serviceDate !== b.serviceDate) return a.serviceDate < b.serviceDate ? 1 : -1
    return a.createdAt < b.createdAt ? 1 : -1
  })
}

export function mergePendingPartPurchases(
  serverPurchases: PartPurchase[] | undefined,
  queueItems: OfflineMutationItem[],
  vehicleId: string | null,
): PartPurchase[] | undefined {
  if (!vehicleId) return serverPurchases

  const pendingPurchases: PartPurchase[] = []
  for (const item of queueItems) {
    if (item.vehicleId !== vehicleId || item.kind !== 'part_purchase_create') continue
    const v = item.payload.values
    pendingPurchases.push({
      id: `${PENDING_ID_PREFIX}${item.id}`,
      userId: item.userId,
      vehicleId: item.vehicleId,
      itemName: v.itemName,
      category: v.category,
      purchaseDate: v.purchaseDate,
      quantity: v.quantity,
      unitPrice: v.unitPrice,
      totalCost: v.totalCost,
      currencyCode: v.currencyCode,
      vendorOrStore: v.vendorOrStore ?? null,
      brandOrPartNumber: v.brandOrPartNumber ?? null,
      notes: v.notes ?? null,
      receiptUrl: null,
      linkedServiceRecordId: v.linkedServiceRecordId ?? null,
      createdAt: item.createdAt,
      updatedAt: item.createdAt,
      pendingSyncStatus: item.status,
      offlineMutationId: item.id,
    })
  }

  if (pendingPurchases.length === 0) {
    return serverPurchases
  }

  return [...pendingPurchases, ...(serverPurchases ?? [])].sort((a, b) => {
    if (a.purchaseDate !== b.purchaseDate) return a.purchaseDate < b.purchaseDate ? 1 : -1
    return a.createdAt < b.createdAt ? 1 : -1
  })
}
