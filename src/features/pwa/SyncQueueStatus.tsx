import { useState } from 'react'
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CloudOff,
  CloudUpload,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/features/preferences/useLanguage'
import { usePwa } from '@/features/pwa/usePwa'
import type { OfflineMutationKind } from '@/lib/pwa/offlineSyncQueue'
import { cn } from '@/lib/utils'

interface SyncQueueStatusProps {
  variant: 'sidebar' | 'mobile-strip'
}

export function SyncQueueStatus({ variant }: SyncQueueStatusProps) {
  const { t } = useLanguage()
  const {
    isOnline,
    syncQueue,
    pendingSyncCount,
    failedSyncCount,
    isSyncing,
    syncNow,
    retryQueuedItem,
    discardQueuedItem,
  } = usePwa()

  const [manualExpanded, setManualExpanded] = useState(false)
  const [busyItemId, setBusyItemId] = useState<string | null>(null)

  if (syncQueue.length === 0) {
    return null
  }

  const hasFailures = failedSyncCount > 0
  const expanded = manualExpanded || hasFailures

  const getKindLabel = (kind: OfflineMutationKind): string => {
    if (kind === 'odometer_create') return t.pwa.queueKindOdometer
    if (kind === 'maintenance_record_create') return t.pwa.queueKindService
    return t.pwa.queueKindPart
  }

  const summaryText = isSyncing
    ? t.pwa.syncQueueSyncingSummary.replace('{count}', String(pendingSyncCount || syncQueue.length))
    : hasFailures && pendingSyncCount === 0
      ? t.pwa.syncQueueFailedSummary.replace('{count}', String(failedSyncCount))
      : t.pwa.syncQueuePendingSummary.replace('{count}', String(pendingSyncCount))

  const handleRetryItem = async (itemId: string) => {
    setBusyItemId(itemId)
    try {
      await retryQueuedItem(itemId)
    } finally {
      setBusyItemId(null)
    }
  }

  const handleDiscardItem = async (itemId: string) => {
    setBusyItemId(itemId)
    try {
      await discardQueuedItem(itemId)
    } finally {
      setBusyItemId(null)
    }
  }

  const StatusIcon = isSyncing
    ? RefreshCw
    : hasFailures
      ? AlertTriangle
      : isOnline
        ? CloudUpload
        : CloudOff

  return (
    <div
      data-testid={variant === 'sidebar' ? 'sync-queue-sidebar' : 'sync-queue-mobile'}
      role={hasFailures ? 'alert' : 'status'}
      aria-live="polite"
      className={cn(
        variant === 'sidebar'
          ? 'rounded-xl border border-[var(--cb-line)] bg-[var(--cb-well)] p-2.5 text-xs'
          : 'border-b border-[var(--cb-line)] bg-[var(--cb-glass-2)] px-3 py-2 text-xs backdrop-blur-md lg:hidden',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={t.pwa.toggleQueueDetails}
          onClick={() => setManualExpanded((prev) => !prev)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 rounded-md"
        >
          <StatusIcon
            className={cn(
              'h-3.5 w-3.5 shrink-0',
              isSyncing && 'animate-spin text-primary',
              !isSyncing && hasFailures && 'text-status-overdue-foreground',
              !isSyncing && !hasFailures && 'text-status-soon-foreground',
            )}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-foreground">{summaryText}</p>
            {hasFailures && pendingSyncCount > 0 ? (
              <p className="truncate text-[11px] text-status-overdue-foreground">
                {t.pwa.syncQueueFailedSummary.replace('{count}', String(failedSyncCount))}
              </p>
            ) : null}
          </div>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          ) : (
            <ChevronDown
              className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          )}
        </button>

        {variant === 'mobile-strip' ? (
          <Button
            size="sm"
            variant={hasFailures ? 'default' : 'secondary'}
            className="h-7 shrink-0 px-2.5 text-[11px]"
            disabled={!isOnline || isSyncing}
            onClick={() => void syncNow()}
          >
            <RefreshCw
              className={cn('h-3 w-3', isSyncing && 'animate-spin')}
              aria-hidden="true"
            />
            <span>{isSyncing ? t.pwa.syncingBtn : t.pwa.syncNowBtn}</span>
          </Button>
        ) : null}
      </div>

      {variant === 'sidebar' ? (
        <Button
          size="sm"
          variant={hasFailures ? 'default' : 'secondary'}
          className="mt-2 h-7 w-full justify-center text-[11px]"
          disabled={!isOnline || isSyncing}
          onClick={() => void syncNow()}
        >
          <RefreshCw
            className={cn('h-3 w-3', isSyncing && 'animate-spin')}
            aria-hidden="true"
          />
          <span>{isSyncing ? t.pwa.syncingBtn : t.pwa.syncNowBtn}</span>
        </Button>
      ) : null}

      {expanded ? (
        <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto border-t border-[var(--cb-line)] pt-2">
          {syncQueue.map((item) => {
            const isFailed = item.status === 'failed'
            const isItemBusy = busyItemId === item.id || item.status === 'syncing'
            return (
              <li
                key={item.id}
                className="flex items-start justify-between gap-2 rounded-lg bg-background/60 px-2 py-1.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">
                    <span className="text-muted-foreground">{getKindLabel(item.kind)}: </span>
                    {item.summaryLabel}
                  </p>
                  {isFailed && item.lastError ? (
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-destructive">
                      {item.lastError}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {isFailed ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      aria-label={`${t.pwa.retryItemBtn} ${item.summaryLabel}`}
                      title={t.pwa.retryItemBtn}
                      disabled={!isOnline || isSyncing || isItemBusy}
                      onClick={() => void handleRetryItem(item.id)}
                    >
                      <RotateCcw className="h-3 w-3" />
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    aria-label={`${t.pwa.discardItemBtn} ${item.summaryLabel}`}
                    title={t.pwa.discardItemBtn}
                    disabled={isItemBusy}
                    onClick={() => void handleDiscardItem(item.id)}
                  >
                    <Trash2 className="h-3 w-3 text-destructive" />
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
