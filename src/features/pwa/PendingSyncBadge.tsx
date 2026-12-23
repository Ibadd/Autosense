import { AlertCircle, CloudOff, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { useLanguage } from '@/features/preferences/useLanguage'
import type { OfflineMutationStatus } from '@/types/domain'

interface PendingSyncBadgeProps {
  status?: OfflineMutationStatus
  className?: string
}

export function PendingSyncBadge({ status, className }: PendingSyncBadgeProps) {
  const { t } = useLanguage()
  if (!status) return null

  if (status === 'failed') {
    return (
      <Badge variant="overdue" className={className}>
        <AlertCircle className="mr-1 h-3 w-3 shrink-0" aria-hidden="true" />
        {t.pwa.syncFailedBadge}
      </Badge>
    )
  }

  return (
    <Badge variant="soon" className={className}>
      {status === 'syncing' ? (
        <RefreshCw className="mr-1 h-3 w-3 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        <CloudOff className="mr-1 h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      {t.pwa.pendingSyncBadge}
    </Badge>
  )
}
