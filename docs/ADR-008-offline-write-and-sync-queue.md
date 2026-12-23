# ADR-008: PWA Offline Write & Account-Isolated Sync Queue

- **Status:** Accepted
- **Date:** 2026-12-23
- **Milestone:** Post-Roadmap Enhancement — Offline Write & Sync Queue (extends ADR-005)

## Context

ADR-005 introduced an installable PWA shell and user-scoped offline read cache (`localStorage`), allowing vehicle owners to inspect vehicle records inside basements, parking garages, or workshops without mobile signal. However, logging a new odometer reading, service record, or self-purchased spare part still failed whenever the device was offline or suffered a mid-request network drop.

AutoSense needs a resilient offline write queue that:
1. Preserves strict multi-account data isolation (`userId` = `auth.uid()`).
2. Reflects queued entries immediately in the UI with clear pending/failed state.
3. Flushes mutations automatically in FIFO order once connectivity returns without creating duplicate inserts.
4. Avoids storing large binary receipt blobs in IndexedDB that risk quota crashes on mobile Safari/Chrome.

## Decisions

### 1. Account-Isolated IndexedDB Sync Queue (`src/lib/pwa/offlineSyncQueue.ts`)
- Persists queued write mutations in IndexedDB database `autosense-offline-sync-v1` (object store `sync_queue`, keyPath `id`, index `by_userId`), with an automatic in-memory fallback when IndexedDB is unavailable (e.g., restricted environments or unit tests).
- Supports the 3 core write mutations:
  - `odometer_create` (manual odometer log)
  - `maintenance_record_create` (service history entry, including optional `syncOdometer` follow-up)
  - `part_purchase_create` (self-purchased spare part entry in `part_purchases`)
- **Strict account isolation:** Every read, enqueue, flush, retry, and discard validates `item.userId === activeUserId`. Switching accounts or signing out immediately resets active queue state in `PwaProvider` and aborts any in-flight flush before the next item via `shouldContinue()`.
- Also added `'odometer'` to `ALLOWED_QUERY_ROOTS` in `src/lib/pwa/offlineCache.ts` so cached odometer readings survive offline reloads alongside `maintenance_records` and `part_purchases`.

### 2. Pure Optimistic Merge & Corbel Pending State UI
- TanStack Query continues to store canonical server data only; the 3 read hooks (`useOdometerReadings`, `useMaintenanceRecords`, `usePartPurchases`) merge cached server rows with the active user's queued items via pure helpers (`mergePendingOdometerReadings`, `mergePendingMaintenanceRecords`, `mergePendingPartPurchases`).
- The 3 create mutation hooks set `networkMode: 'always'` so submissions execute immediately while offline (or seamlessly catch offline/network fetch errors on text-only writes) and enqueue into IndexedDB.
- Queued rows render a bilingual Corbel `PendingSyncBadge` (**"Pending sync" / "Menunggu sinkronisasi"**, or **"Sync failed" / "Gagal sinkronisasi"** on permanent failure) across Dashboard, Odometer History, Maintenance, and Expenses views. Pending rows hide server-only Edit actions and route Delete directly to queue discard.
- Added `SyncQueueStatus` in the Desktop sidebar and Mobile 375px safe-zone top strip (and Settings PWA card). It renders `null` when online with an empty queue, and otherwise shows pending/failed counts, a **"Sync Now" / "Sinkronkan Sekarang"** trigger, and per-item **Retry / Remove** controls.

### 3. Safe Offline Receipt Handling (No IndexedDB Blobs)
- Receipt image/PDF blobs are never stored in IndexedDB.
- When offline, `RecordFormDialog` and `PartPurchaseFormDialog` disable the receipt file `<input>` and display a clear bilingual notice explaining that text entries can still be saved offline and synced automatically, while receipt photos can be attached later once back online.
- If a user is online with a receipt file attached and encounters a mid-request network error, the mutation fails visibly rather than silently discarding the selected receipt.

### 4. FIFO Auto-Sync, Anti-Duplication & Error Classification
- `PwaProvider` automatically flushes pending items in FIFO order (`sequence`, `createdAt`) on `online`, `visibilitychange` (visible + online), `focus` (online), and initial authenticated online load, as well as manually via **Sync Now**.
- **Anti-duplication:**
  - Enqueue deduplicates identical `(userId, vehicleId, kind, payload)` submissions within a 10-second window (or matching `idempotencyKey`).
  - Flush holds a per-user in-flight Promise lock (`inFlightFlushes`) plus per-item `inFlightItemIds` guard so concurrent triggers (`online` + `focus` + manual click) never dispatch duplicate HTTP `POST` calls.
  - Each item is deleted from IndexedDB immediately upon server success, and the official returned row is upserted into TanStack Query cache before invalidation so the pending badge transitions seamlessly into the official record.
- **Error classification:**
  - Network/offline errors revert the item to `pending` and halt the FIFO loop until connectivity returns.
  - Permanent client/RLS/constraint errors (HTTP 4xx except 408/429, Postgres constraint codes, or reaching `MAX_SYNC_ATTEMPTS = 3`) mark the item `failed` with its error message so the user can **Retry** or **Remove** it without blocking other independent items.

## Consequences
- Drivers can record odometer readings, workshop services, and spare-part purchases reliably without signal and have them appear immediately in charts, KPIs, and lists.
- Multi-account switching remains completely isolated and safe on shared devices.
- Future enhancements (e.g., offline edit/delete conflict resolution or Background Sync API integration) can extend `OfflineMutationKind` on top of the same IndexedDB store.
