import { differenceInCalendarDays, isValid, parseISO, subMonths } from 'date-fns'
import type {
  ExpenseSourceFilter,
  MonthlyExpenseSummary,
  UnifiedExpenseItem,
} from '@/lib/expense-engine'
import type {
  EvaluatedSchedule,
  MaintenanceSummaryCounts,
} from '@/lib/maintenance-engine'
import type {
  MaintenanceRecord,
  MaintenanceStatus,
  OdometerReading,
} from '@/types/domain'

export interface MaintenanceStatusSlice {
  status: MaintenanceStatus
  count: number
  percent: number
}

export interface MaintenanceHealthSummary {
  slices: MaintenanceStatusSlice[]
  totalSchedules: number
  activeSchedules: number
  attentionCount: number
  trackedActiveCount: number
  upToDatePercent: number | null
}

export function buildMaintenanceStatusSummary(
  counts: MaintenanceSummaryCounts,
): MaintenanceHealthSummary {
  const ordered: Array<{ status: MaintenanceStatus; count: number }> = [
    { status: 'overdue', count: counts.overdue },
    { status: 'due', count: counts.due },
    { status: 'due_soon', count: counts.dueSoon },
    { status: 'up_to_date', count: counts.upToDate },
    { status: 'unknown', count: counts.unknown },
    { status: 'inactive', count: counts.inactive },
  ]

  const total = counts.total
  const slices: MaintenanceStatusSlice[] = ordered
    .filter((entry) => entry.count > 0)
    .map((entry) => ({
      status: entry.status,
      count: entry.count,
      percent: total > 0 ? Math.round((entry.count / total) * 1000) / 10 : 0,
    }))

  const activeSchedules = Math.max(0, total - counts.inactive)
  const attentionCount = counts.overdue + counts.due + counts.dueSoon
  const trackedActiveCount = activeSchedules - counts.unknown
  const upToDatePercent =
    trackedActiveCount > 0 ? Math.round((counts.upToDate / trackedActiveCount) * 100) : null

  return {
    slices,
    totalSchedules: total,
    activeSchedules,
    attentionCount,
    trackedActiveCount,
    upToDatePercent,
  }
}

export interface OdometerTrendPoint {
  id: string
  date: string
  odometerKm: number
  source: OdometerReading['source']
}

export interface OdometerTrendSummary {
  points: OdometerTrendPoint[]
  totalDistanceTrackedKm: number | null
  averageMonthlyKm: number | null
  daySpan: number
}

export function buildOdometerTrendSummary(readings: OdometerReading[]): OdometerTrendSummary {
  if (readings.length === 0) {
    return {
      points: [],
      totalDistanceTrackedKm: null,
      averageMonthlyKm: null,
      daySpan: 0,
    }
  }

  const chronological = [...readings].sort((a, b) => {
    if (a.readingDate !== b.readingDate) {
      return a.readingDate < b.readingDate ? -1 : 1
    }
    return a.odometerKm - b.odometerKm
  })

  // Keep the highest reading when multiple readings exist on the same date so the chart stays clean
  const byDate = new Map<string, OdometerReading>()
  for (const reading of chronological) {
    const existing = byDate.get(reading.readingDate)
    if (!existing || reading.odometerKm >= existing.odometerKm) {
      byDate.set(reading.readingDate, reading)
    }
  }

  const points: OdometerTrendPoint[] = [...byDate.values()].map((reading) => ({
    id: reading.id,
    date: reading.readingDate,
    odometerKm: reading.odometerKm,
    source: reading.source,
  }))

  if (points.length < 2) {
    return {
      points,
      totalDistanceTrackedKm: null,
      averageMonthlyKm: null,
      daySpan: 0,
    }
  }

  const first = points[0]
  const last = points[points.length - 1]
  const distanceKm = Math.max(0, last.odometerKm - first.odometerKm)
  const firstDate = parseISO(first.date)
  const lastDate = parseISO(last.date)
  const daySpan =
    isValid(firstDate) && isValid(lastDate)
      ? Math.max(0, differenceInCalendarDays(lastDate, firstDate))
      : 0

  const averageMonthlyKm =
    daySpan >= 7 ? Math.round((distanceKm / daySpan) * 30.4375) : null

  return {
    points,
    totalDistanceTrackedKm: distanceKm,
    averageMonthlyKm,
    daySpan,
  }
}

export interface MonthlyExpenseChartPoint {
  month: string
  total: number
  count: number
  workshopTotal?: number
  selfPurchasedTotal?: number
  workshopCount?: number
  selfPurchasedCount?: number
}

export function buildMonthlyExpenseChartData(
  monthlyTotals: Array<
    MonthlyExpenseSummary & {
      workshopTotal?: number
      selfPurchasedTotal?: number
      workshopCount?: number
      selfPurchasedCount?: number
    }
  >,
  maxMonths = 12,
): MonthlyExpenseChartPoint[] {
  const valid = monthlyTotals
    .filter((entry) => /^\d{4}-\d{2}$/.test(entry.month))
    .sort((a, b) => (a.month < b.month ? -1 : 1))

  if (valid.length <= maxMonths) {
    return valid
  }

  return valid.slice(valid.length - maxMonths)
}

export type ScheduleStatusFilter =
  | 'all'
  | 'attention'
  | 'overdue'
  | 'due'
  | 'due_soon'
  | 'up_to_date'
  | 'unknown'
  | 'inactive'

export interface ScheduleFilterOptions {
  status: ScheduleStatusFilter
  query: string
  category: string
}

export function filterMaintenanceSchedules(
  items: EvaluatedSchedule[],
  filters: ScheduleFilterOptions,
): EvaluatedSchedule[] {
  const q = filters.query.trim().toLowerCase()

  return items.filter((item) => {
    if (filters.status === 'attention') {
      if (
        item.status !== 'overdue' &&
        item.status !== 'due' &&
        item.status !== 'due_soon'
      ) {
        return false
      }
    } else if (filters.status !== 'all' && item.status !== filters.status) {
      return false
    }

    if (filters.category && (item.schedule.category ?? '') !== filters.category) {
      return false
    }

    if (!q) return true

    return (
      item.schedule.itemName.toLowerCase().includes(q) ||
      (item.schedule.category?.toLowerCase().includes(q) ?? false) ||
      (item.schedule.scheduleSourceNote?.toLowerCase().includes(q) ?? false)
    )
  })
}

export type RecordCompletionFilter = 'all' | 'completed' | 'incomplete'
export type RecordReceiptFilter = 'all' | 'with_receipt' | 'without_receipt'
export type RecordSortOrder = 'date_desc' | 'date_asc' | 'cost_desc' | 'cost_asc'

export interface MaintenanceRecordFilterOptions {
  query: string
  category: string
  dateFrom: string
  dateTo: string
  completion: RecordCompletionFilter
  receipt: RecordReceiptFilter
  sortBy: RecordSortOrder
}

export function filterMaintenanceRecords(
  records: MaintenanceRecord[],
  filters: MaintenanceRecordFilterOptions,
): MaintenanceRecord[] {
  const q = filters.query.trim().toLowerCase()

  const filtered = records.filter((record) => {
    if (filters.category && (record.category ?? '') !== filters.category) {
      return false
    }

    if (filters.dateFrom && record.serviceDate < filters.dateFrom) {
      return false
    }

    if (filters.dateTo && record.serviceDate > filters.dateTo) {
      return false
    }

    if (filters.completion === 'completed' && !record.isCompleted) {
      return false
    }
    if (filters.completion === 'incomplete' && record.isCompleted) {
      return false
    }

    if (filters.receipt === 'with_receipt' && !record.receiptPath) {
      return false
    }
    if (filters.receipt === 'without_receipt' && record.receiptPath) {
      return false
    }

    if (!q) return true

    return (
      record.title.toLowerCase().includes(q) ||
      (record.category?.toLowerCase().includes(q) ?? false) ||
      (record.description?.toLowerCase().includes(q) ?? false) ||
      (record.workshopName?.toLowerCase().includes(q) ?? false) ||
      (record.notes?.toLowerCase().includes(q) ?? false)
    )
  })

  return [...filtered].sort((a, b) => {
    switch (filters.sortBy) {
      case 'date_asc':
        return a.serviceDate.localeCompare(b.serviceDate) || a.createdAt.localeCompare(b.createdAt)
      case 'cost_desc': {
        const costA = a.costAmount ?? -1
        const costB = b.costAmount ?? -1
        return costB - costA || b.serviceDate.localeCompare(a.serviceDate)
      }
      case 'cost_asc': {
        const costA = a.costAmount ?? Number.POSITIVE_INFINITY
        const costB = b.costAmount ?? Number.POSITIVE_INFINITY
        return costA - costB || b.serviceDate.localeCompare(a.serviceDate)
      }
      case 'date_desc':
      default:
        return b.serviceDate.localeCompare(a.serviceDate) || b.createdAt.localeCompare(a.createdAt)
    }
  })
}

export type ExpensePeriodPreset =
  | 'all'
  | 'this_year'
  | 'last_12_months'
  | 'last_6_months'
  | 'last_3_months'

export interface ExpenseFilterOptions {
  period: ExpensePeriodPreset
  category: string
  query: string
  referenceDate?: Date
}

function getCutoffIsoDate(period: ExpensePeriodPreset, referenceDate: Date): string | null {
  if (period === 'all') return null
  if (period === 'this_year') {
    return `${referenceDate.getFullYear()}-01-01`
  }

  const monthsBack =
    period === 'last_12_months' ? 12 : period === 'last_6_months' ? 6 : 3
  const cutoff = subMonths(referenceDate, monthsBack)
  const year = cutoff.getFullYear()
  const month = String(cutoff.getMonth() + 1).padStart(2, '0')
  const day = String(cutoff.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function filterExpenseRecords(
  records: MaintenanceRecord[],
  filters: ExpenseFilterOptions,
): MaintenanceRecord[] {
  const referenceDate = filters.referenceDate ?? new Date()
  const cutoffIso = getCutoffIsoDate(filters.period, referenceDate)
  const q = filters.query.trim().toLowerCase()

  return records.filter((record) => {
    if (cutoffIso && record.serviceDate < cutoffIso) {
      return false
    }

    if (filters.category && (record.category ?? '') !== filters.category) {
      return false
    }

    if (!q) return true

    return (
      record.title.toLowerCase().includes(q) ||
      (record.category?.toLowerCase().includes(q) ?? false) ||
      (record.workshopName?.toLowerCase().includes(q) ?? false) ||
      (record.description?.toLowerCase().includes(q) ?? false) ||
      (record.notes?.toLowerCase().includes(q) ?? false)
    )
  })
}

export interface UnifiedExpenseFilterOptions extends ExpenseFilterOptions {
  source: ExpenseSourceFilter
}

export function filterUnifiedExpenses(
  items: UnifiedExpenseItem[],
  filters: UnifiedExpenseFilterOptions,
): UnifiedExpenseItem[] {
  const referenceDate = filters.referenceDate ?? new Date()
  const cutoffIso = getCutoffIsoDate(filters.period, referenceDate)
  const q = filters.query.trim().toLowerCase()

  return items.filter((item) => {
    if (filters.source !== 'all' && item.source !== filters.source) {
      return false
    }

    if (cutoffIso && item.date < cutoffIso) {
      return false
    }

    if (filters.category && (item.category ?? '') !== filters.category) {
      return false
    }

    if (!q) return true

    return (
      item.title.toLowerCase().includes(q) ||
      (item.category?.toLowerCase().includes(q) ?? false) ||
      (item.vendorOrWorkshop?.toLowerCase().includes(q) ?? false) ||
      (item.brandOrPartNumber?.toLowerCase().includes(q) ?? false) ||
      (item.description?.toLowerCase().includes(q) ?? false) ||
      (item.notes?.toLowerCase().includes(q) ?? false)
    )
  })
}
