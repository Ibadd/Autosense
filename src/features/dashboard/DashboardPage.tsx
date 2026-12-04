import { Link } from 'react-router'
import { AlertTriangle, CalendarClock, Car, Gauge, Receipt } from 'lucide-react'
import { EmptyState } from '@/components/layout/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const SUMMARY_CARDS = [
  {
    title: 'Current Odometer',
    value: '—',
    detail: 'No vehicle registered yet',
    icon: Gauge,
  },
  {
    title: 'Upcoming Maintenance',
    value: '0',
    detail: 'Items due soon or due',
    icon: CalendarClock,
  },
  {
    title: 'Overdue Items',
    value: '0',
    detail: 'Items past configured interval',
    icon: AlertTriangle,
  },
  {
    title: 'Maintenance Spend',
    value: '—',
    detail: 'Recorded service expenses',
    icon: Receipt,
  },
] as const

export function DashboardPage() {
  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Overview of your active vehicle's odometer, maintenance status, and recorded expenses."
        actions={
          <Link to="/garage">
            <Button variant="outline">Open My Garage</Button>
          </Link>
        }
      />

      <section
        aria-label="Vehicle summary metrics"
        className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {SUMMARY_CARDS.map(({ title, value, detail, icon: Icon }) => (
          <Card key={title}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
              <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tracking-tight">{value}</div>
              <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <EmptyState
            icon={<Car className="h-6 w-6" aria-hidden="true" />}
            title="No vehicles in your garage yet"
            description="Once Supabase authentication and vehicle management are wired in Phase 1, your active vehicle's upcoming schedules, overdue items, and recent service history will appear here."
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Maintenance Status Legend</CardTitle>
            <CardDescription>
              Deterministic statuses calculated from your schedules, service history, and mileage.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="ok">Up to Date</Badge>
              <span className="text-xs text-muted-foreground">Above due-soon thresholds</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Badge variant="soon">Due Soon</Badge>
              <span className="text-xs text-muted-foreground">Approaching km or date threshold</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Badge variant="due">Due</Badge>
              <span className="text-xs text-muted-foreground">Configured threshold reached</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Badge variant="overdue">Overdue</Badge>
              <span className="text-xs text-muted-foreground">Configured threshold passed</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Badge variant="unknown">Unknown</Badge>
              <span className="text-xs text-muted-foreground">Needs baseline or odometer data</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
