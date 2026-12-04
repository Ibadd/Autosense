import { Car } from 'lucide-react'
import { EmptyState } from '@/components/layout/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'

export function GaragePage() {
  return (
    <div>
      <PageHeader
        title="My Garage"
        description="Register and manage one or more vehicles, specifications, and odometer logs."
        actions={
          <Button disabled title="Available in Phase 1">
            Add Vehicle (Phase 1)
          </Button>
        }
      />

      <EmptyState
        icon={<Car className="h-6 w-6" aria-hidden="true" />}
        title="Your garage is ready for Phase 1"
        description="Vehicle creation, editing, deletion, and odometer tracking will connect to Supabase PostgreSQL with Row Level Security in the next milestone."
      />
    </div>
  )
}
