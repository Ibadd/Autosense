import { Badge, type BadgeProps } from '@/components/ui/badge'
import { useLanguage } from '@/features/preferences/useLanguage'
import type { MaintenanceStatus } from '@/types/domain'

const STATUS_VARIANT: Record<MaintenanceStatus, BadgeProps['variant']> = {
  up_to_date: 'ok',
  due_soon: 'soon',
  due: 'due',
  overdue: 'overdue',
  unknown: 'unknown',
  inactive: 'outline',
}

export function StatusBadge({ status }: { status: MaintenanceStatus }) {
  const { t } = useLanguage()
  return <Badge variant={STATUS_VARIANT[status]}>{t.status[status]}</Badge>
}
