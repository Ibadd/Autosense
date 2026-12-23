import { describe, expect, it, vi } from 'vitest'
import {
  createMemorySyncQueueStorage,
  createOfflineSyncQueueEngine,
  isOfflineOrNetworkError,
  isPermanentSyncError,
  MAX_SYNC_ATTEMPTS,
  mergePendingMaintenanceRecords,
  mergePendingOdometerReadings,
  mergePendingPartPurchases,
  PENDING_ID_PREFIX,
  type OfflineMutationItem,
} from '@/lib/pwa/offlineSyncQueue'
import type { MaintenanceRecord, OdometerReading, PartPurchase } from '@/types/domain'

function makeOdometerInput(userId: string, vehicleId: string, odometerKm: number, readingDate = '2026-12-20') {
  return {
    userId,
    vehicleId,
    kind: 'odometer_create' as const,
    summaryLabel: `${odometerKm.toLocaleString('en-US')} km`,
    payload: {
      values: {
        readingDate,
        odometerKm,
        notes: `Note ${odometerKm}`,
      },
    },
  }
}

function makeMaintenanceInput(
  userId: string,
  vehicleId: string,
  title: string,
  options?: { syncOdometer?: boolean; odometerKm?: number | null },
) {
  return {
    userId,
    vehicleId,
    kind: 'maintenance_record_create' as const,
    summaryLabel: title,
    payload: {
      values: {
        maintenanceScheduleId: null,
        serviceDate: '2026-12-21',
        odometerKm: options?.odometerKm ?? 25500,
        title,
        category: 'Fluids & Filters',
        description: null,
        workshopName: 'AutoCare Garage',
        costAmount: 850000,
        currencyCode: 'IDR',
        isCompleted: true,
        notes: null,
        syncOdometer: options?.syncOdometer ?? true,
      },
    },
  }
}

function makePartPurchaseInput(userId: string, vehicleId: string, itemName: string) {
  return {
    userId,
    vehicleId,
    kind: 'part_purchase_create' as const,
    summaryLabel: itemName,
    payload: {
      values: {
        itemName,
        category: 'spare_part' as const,
        purchaseDate: '2026-12-22',
        quantity: 2,
        unitPrice: 150000,
        totalCost: 300000,
        currencyCode: 'IDR',
        vendorOrStore: 'Tokopedia',
        brandOrPartNumber: 'Denso IK20',
        notes: null,
        linkedServiceRecordId: null,
      },
    },
  }
}

describe('OfflineSyncQueueEngine', () => {
  it('strictly isolates queued mutations per userId across account switches', async () => {
    const engine = createOfflineSyncQueueEngine(createMemorySyncQueueStorage())

    const { item: userAItem } = await engine.enqueue(makeOdometerInput('user-a', 'veh-1', 25100), 1000)
    await engine.enqueue(makePartPurchaseInput('user-b', 'veh-2', 'Cabin Filter'), 2000)

    const userAList = await engine.list('user-a')
    const userBList = await engine.list('user-b')

    expect(userAList).toHaveLength(1)
    expect(userAList[0].id).toBe(userAItem.id)
    expect(userBList).toHaveLength(1)
    expect(userBList[0].kind).toBe('part_purchase_create')

    // User B cannot discard or retry User A's queued item
    expect(await engine.discardItem('user-b', userAItem.id)).toBe(false)
    expect(await engine.retryItem('user-b', userAItem.id)).toBe(false)
    expect(await engine.list('user-a')).toHaveLength(1)

    // Flushing as User B only sends User B's item and leaves User A untouched
    const executedBy: string[] = []
    const flushB = await engine.flush(
      'user-b',
      async (item) => {
        executedBy.push(`${item.userId}:${item.kind}`)
        return { id: 'server-b-1' }
      },
      { isOnline: () => true },
    )

    expect(flushB.syncedCount).toBe(1)
    expect(executedBy).toEqual(['user-b:part_purchase_create'])
    expect(await engine.list('user-b')).toHaveLength(0)
    expect(await engine.list('user-a')).toHaveLength(1)
  })

  it('flushes queued items in strict FIFO order across all 3 mutation kinds', async () => {
    const engine = createOfflineSyncQueueEngine(createMemorySyncQueueStorage())

    await engine.enqueue(makeOdometerInput('user-a', 'veh-1', 25200), 1000)
    await engine.enqueue(makeMaintenanceInput('user-a', 'veh-1', 'Engine Oil Change'), 1000)
    await engine.enqueue(makePartPurchaseInput('user-a', 'veh-1', 'Air Filter'), 1000)

    const executionOrder: string[] = []
    const syncedCallbacks: string[] = []

    const result = await engine.flush(
      'user-a',
      async (item) => {
        executionOrder.push(`${item.kind}:${item.summaryLabel}`)
        return { id: `srv-${executionOrder.length}` }
      },
      {
        isOnline: () => true,
        onItemSynced: (item) => {
          syncedCallbacks.push(item.summaryLabel)
        },
      },
    )

    expect(result).toEqual({
      syncedCount: 3,
      failedCount: 0,
      remainingCount: 0,
      stoppedOffline: false,
      skippedBecauseInFlight: false,
    })
    expect(executionOrder).toEqual([
      'odometer_create:25,200 km',
      'maintenance_record_create:Engine Oil Change',
      'part_purchase_create:Air Filter',
    ])
    expect(syncedCallbacks).toEqual(['25,200 km', 'Engine Oil Change', 'Air Filter'])
    expect(await engine.list('user-a')).toHaveLength(0)
  })

  it('prevents duplicates via enqueue deduplication and concurrent in-flight flush lock', async () => {
    const engine = createOfflineSyncQueueEngine(createMemorySyncQueueStorage())

    // Rapid double-submit of identical payload within dedupe window
    const first = await engine.enqueue(makeOdometerInput('user-a', 'veh-1', 26000), 10_000)
    const second = await engine.enqueue(makeOdometerInput('user-a', 'veh-1', 26000), 12_000)

    expect(first.deduplicated).toBe(false)
    expect(second.deduplicated).toBe(true)
    expect(second.item.id).toBe(first.item.id)
    expect(await engine.list('user-a')).toHaveLength(1)

    // Trigger 3 concurrent flushes (e.g., online + focus + manual Sync Now)
    let releaseExecutor!: () => void
    const executor = vi.fn(
      () =>
        new Promise<{ id: string }>((resolve) => {
          releaseExecutor = () => resolve({ id: 'srv-odo-1' })
        }),
    )

    const flush1 = engine.flush('user-a', executor, { isOnline: () => true })
    const flush2 = engine.flush('user-a', executor, { isOnline: () => true })
    const flush3 = engine.flush('user-a', executor, { isOnline: () => true })

    // Give microtasks a tick so executor starts
    await new Promise((r) => setTimeout(r, 0))
    expect(executor).toHaveBeenCalledTimes(1)
    expect(engine.isFlushing('user-a')).toBe(true)

    releaseExecutor()
    const [r1, r2, r3] = await Promise.all([flush1, flush2, flush3])

    expect(executor).toHaveBeenCalledTimes(1)
    expect(r1.syncedCount).toBe(1)
    expect(r1.skippedBecauseInFlight).toBe(false)
    expect(r2.skippedBecauseInFlight).toBe(true)
    expect(r3.skippedBecauseInFlight).toBe(true)
    expect(await engine.list('user-a')).toHaveLength(0)
  })

  it('stops flush safely on network drop and resumes cleanly when back online', async () => {
    const engine = createOfflineSyncQueueEngine(createMemorySyncQueueStorage())
    await engine.enqueue(makeOdometerInput('user-a', 'veh-1', 26100), 1000)
    await engine.enqueue(makeOdometerInput('user-a', 'veh-1', 26200), 2000)

    const failOnSecond = vi
      .fn()
      .mockResolvedValueOnce({ id: 'srv-1' })
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))

    const firstAttempt = await engine.flush('user-a', failOnSecond, { isOnline: () => true })
    expect(firstAttempt.syncedCount).toBe(1)
    expect(firstAttempt.stoppedOffline).toBe(true)
    expect(firstAttempt.remainingCount).toBe(1)

    const remaining = await engine.list('user-a')
    expect(remaining).toHaveLength(1)
    expect(remaining[0].status).toBe('pending')
    expect(remaining[0].attempts).toBe(1)

    // Back online: only the second item runs (first was already deleted upon success)
    const succeedSecond = vi.fn().mockResolvedValue({ id: 'srv-2' })
    const secondAttempt = await engine.flush('user-a', succeedSecond, { isOnline: () => true })
    expect(secondAttempt.syncedCount).toBe(1)
    expect(secondAttempt.remainingCount).toBe(0)
    expect(succeedSecond).toHaveBeenCalledTimes(1)
  })

  it('marks permanent errors as failed, skips them on auto-flush, and supports retry & discard', async () => {
    const engine = createOfflineSyncQueueEngine(createMemorySyncQueueStorage())
    const { item: badItem } = await engine.enqueue(makeOdometerInput('user-a', 'veh-1', 27000), 1000)
    await engine.enqueue(makePartPurchaseInput('user-a', 'veh-1', 'Oil Filter'), 2000)

    const executor = vi.fn(async (item: OfflineMutationItem) => {
      if (item.id === badItem.id) {
        throw Object.assign(new Error('new row violates row-level security policy'), {
          code: '42501',
          status: 403,
        })
      }
      return { id: 'srv-part-1' }
    })

    const res = await engine.flush('user-a', executor, { isOnline: () => true })
    expect(res.syncedCount).toBe(1)
    expect(res.failedCount).toBe(1)
    expect(res.remainingCount).toBe(1)

    const afterFail = await engine.list('user-a')
    expect(afterFail[0].status).toBe('failed')
    expect(afterFail[0].lastError).toContain('row-level security')

    // Auto-flush does not re-attempt failed items
    const autoExecutor = vi.fn()
    await engine.flush('user-a', autoExecutor, { isOnline: () => true })
    expect(autoExecutor).not.toHaveBeenCalled()

    // Manual retry resets to pending and succeeds
    expect(await engine.retryItem('user-a', badItem.id)).toBe(true)
    const retryExecutor = vi.fn().mockResolvedValue({ id: 'srv-odo-fixed' })
    const retryRes = await engine.flush('user-a', retryExecutor, { isOnline: () => true })
    expect(retryRes.syncedCount).toBe(1)
    expect(await engine.list('user-a')).toHaveLength(0)

    // Repeated transient server errors eventually mark failed after MAX_SYNC_ATTEMPTS
    const { item: flakyItem } = await engine.enqueue(makeOdometerInput('user-a', 'veh-1', 28000), 3000)
    const server500 = vi.fn().mockRejectedValue(Object.assign(new Error('Server 500'), { status: 500 }))
    for (let i = 0; i < MAX_SYNC_ATTEMPTS; i += 1) {
      await engine.flush('user-a', server500, { isOnline: () => true })
    }
    const flakyList = await engine.list('user-a')
    expect(flakyList[0].status).toBe('failed')

    // Discard removes failed item cleanly
    expect(await engine.discardItem('user-a', flakyItem.id)).toBe(true)
    expect(await engine.list('user-a')).toHaveLength(0)
  })

  it('aborts flush mid-run if shouldContinue returns false (e.g. account logout)', async () => {
    const engine = createOfflineSyncQueueEngine(createMemorySyncQueueStorage())
    await engine.enqueue(makeOdometerInput('user-a', 'veh-1', 29000), 1000)
    await engine.enqueue(makeOdometerInput('user-a', 'veh-1', 29500), 2000)

    let activeUser: string | null = 'user-a'
    const executed: number[] = []
    await engine.flush(
      'user-a',
      async (item) => {
        if (item.kind === 'odometer_create') {
          executed.push(item.payload.values.odometerKm)
        }
        // Simulate logout right after first item completes
        activeUser = null
        return { id: 'srv-1' }
      },
      {
        isOnline: () => true,
        shouldContinue: () => activeUser === 'user-a',
      },
    )

    expect(executed).toEqual([29000])
    expect(await engine.list('user-a')).toHaveLength(1)
  })

  it('classifies offline/network vs permanent errors accurately', () => {
    expect(isOfflineOrNetworkError(new TypeError('Failed to fetch'), true)).toBe(true)
    expect(isOfflineOrNetworkError(new Error('Anything'), false)).toBe(true)
    expect(isOfflineOrNetworkError(new Error('Row-level security violation'), true)).toBe(false)

    expect(isPermanentSyncError({ code: '23505', message: 'duplicate key' })).toBe(true)
    expect(isPermanentSyncError({ status: 400, message: 'Bad request' })).toBe(true)
    expect(isPermanentSyncError({ status: 503, message: 'Service unavailable' })).toBe(false)
  })

  it('merges pending queue items optimistically into odometer, maintenance, and part purchase lists', async () => {
    const engine = createOfflineSyncQueueEngine(createMemorySyncQueueStorage())
    await engine.enqueue(makeOdometerInput('user-a', 'veh-1', 25200, '2026-12-20'), 1000)
    await engine.enqueue(
      makeMaintenanceInput('user-a', 'veh-1', 'Offline Oil Service', {
        syncOdometer: true,
        odometerKm: 25600,
      }),
      2000,
    )
    await engine.enqueue(makePartPurchaseInput('user-a', 'veh-1', 'Offline Brake Fluid'), 3000)
    // Different vehicle item must not bleed into veh-1
    await engine.enqueue(makePartPurchaseInput('user-a', 'veh-2', 'Other Vehicle Part'), 4000)

    const queue = await engine.list('user-a')

    const serverOdo: OdometerReading[] = [
      {
        id: 'odo-server-1',
        ownerId: 'user-a',
        vehicleId: 'veh-1',
        maintenanceRecordId: null,
        readingDate: '2026-12-01',
        odometerKm: 24500,
        source: 'manual',
        notes: null,
        createdAt: '2026-12-01T08:00:00.000Z',
      },
    ]
    const mergedOdo = mergePendingOdometerReadings(serverOdo, queue, 'veh-1')!
    expect(mergedOdo).toHaveLength(3) // 25600 (service sync), 25200 (manual pending), 24500 (server)
    expect(mergedOdo[0].odometerKm).toBe(25600)
    expect(mergedOdo[0].pendingSyncStatus).toBe('pending')
    expect(mergedOdo[1].odometerKm).toBe(25200)
    expect(mergedOdo[1].id.startsWith(PENDING_ID_PREFIX)).toBe(true)

    const serverRecords: MaintenanceRecord[] = []
    const mergedRecords = mergePendingMaintenanceRecords(serverRecords, queue, 'veh-1')!
    expect(mergedRecords).toHaveLength(1)
    expect(mergedRecords[0].title).toBe('Offline Oil Service')
    expect(mergedRecords[0].pendingSyncStatus).toBe('pending')

    const serverParts: PartPurchase[] = []
    const mergedParts = mergePendingPartPurchases(serverParts, queue, 'veh-1')!
    expect(mergedParts).toHaveLength(1)
    expect(mergedParts[0].itemName).toBe('Offline Brake Fluid')
    expect(mergedParts[0].pendingSyncStatus).toBe('pending')
  })
})
