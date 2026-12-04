import { Wrench } from 'lucide-react'
import { EmptyState } from '@/components/layout/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'

export function MaintenancePage() {
  return (
    <div>
      <PageHeader
        title="Maintenance"
        description="Configure component service intervals, monitor upcoming and overdue items, and log service history."
        actions={
          <Button disabled title="Available in Phase 2">
            Log Service (Phase 2)
          </Button>
        }
      />

      <EmptyState
        icon={<Wrench className="h-6 w-6" aria-hidden="true" />}
        title="Maintenance schedules and history arrive in Phase 2"
        description="AutoSense never invents manufacturer intervals. You will configure your own mileage and time intervals, record completed services, and upload receipts."
      />
    </div>
  )
}
