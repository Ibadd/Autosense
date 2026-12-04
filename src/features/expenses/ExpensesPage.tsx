import { Receipt } from 'lucide-react'
import { EmptyState } from '@/components/layout/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'

export function ExpensesPage() {
  return (
    <div>
      <PageHeader
        title="Expenses"
        description="Review recorded maintenance spending, monthly summaries, and category breakdowns."
      />

      <EmptyState
        icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
        title="No recorded maintenance expenses yet"
        description="Maintenance totals, category summaries, and charts will be computed directly from your saved service records—strictly separate from fuel, tax, or insurance costs."
      />
    </div>
  )
}
