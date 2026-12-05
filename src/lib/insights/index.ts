import { differenceInCalendarDays, isValid, parseISO } from 'date-fns'
import { buildOdometerTrendSummary } from '@/lib/analytics'
import { calculateMaintenanceExpenses } from '@/lib/expense-engine'
import type { EvaluatedSchedule } from '@/lib/maintenance-engine'
import type {
  MaintenanceRecord,
  ObdImportSession,
  OdometerReading,
} from '@/types/domain'

export interface RepeatedReplacementPattern {
  key: string
  label: string
  countIn12Months: number
  totalCount: number
  dates: string[]
}

export interface WorkshopSummary {
  workshopName: string
  visitCount: number
  totalsByCurrency: Record<string, number>
}

export interface CostPerKmMetric {
  currencyCode: string
  totalSpend: number
  trackedDistanceKm: number
  costPerKm: number
}

export interface ObdObservation {
  sessionId: string
  recordedAt: string
  kind: 'dtc' | 'coolant_high' | 'fuel_trim_elevated'
  detail: string
}

export interface VehicleInsightsReport {
  totalRecords: number
  completedRecords: number
  receiptCoveragePercent: number | null
  averageDaysBetweenServices: number | null
  trackedDistanceKm: number | null
  averageMonthlyKm: number | null
  costPerKmByCurrency: CostPerKmMetric[]
  workshops: WorkshopSummary[]
  repeatedReplacements: RepeatedReplacementPattern[]
  unknownSchedules: EvaluatedSchedule[]
  recordsMissingOdometerCount: number
  recordsMissingCostCount: number
  obdObservations: ObdObservation[]
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100
}

export function buildVehicleInsightsReport(params: {
  evaluatedSchedules: EvaluatedSchedule[]
  records: MaintenanceRecord[]
  readings: OdometerReading[]
  obdSessions: ObdImportSession[]
  defaultCurrency?: string
}): VehicleInsightsReport {
  const {
    evaluatedSchedules,
    records,
    readings,
    obdSessions,
    defaultCurrency = 'USD',
  } = params

  const completedRecords = records.filter((r) => r.isCompleted)
  const withReceiptCount = records.filter((r) => Boolean(r.receiptPath)).length
  const receiptCoveragePercent =
    records.length > 0 ? Math.round((withReceiptCount / records.length) * 100) : null

  // Average days between distinct service dates
  const distinctDates = [...new Set(completedRecords.map((r) => r.serviceDate))]
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort()
  let averageDaysBetweenServices: number | null = null
  if (distinctDates.length >= 2) {
    const first = parseISO(distinctDates[0])
    const last = parseISO(distinctDates[distinctDates.length - 1])
    if (isValid(first) && isValid(last)) {
      const span = Math.max(0, differenceInCalendarDays(last, first))
      if (span > 0) {
        averageDaysBetweenServices = Math.round(span / (distinctDates.length - 1))
      }
    }
  }

  // Odometer trend & cost per km (only when tracked distance >= 100 km)
  const odoTrend = buildOdometerTrendSummary(readings)
  const expenseReport = calculateMaintenanceExpenses(records, defaultCurrency)
  const costPerKmByCurrency: CostPerKmMetric[] = []
  if (odoTrend.totalDistanceTrackedKm !== null && odoTrend.totalDistanceTrackedKm >= 100) {
    for (const currency of expenseReport.currencies) {
      const summary = expenseReport.byCurrency[currency]
      if (!summary || summary.totalAmount <= 0) continue
      costPerKmByCurrency.push({
        currencyCode: currency,
        totalSpend: summary.totalAmount,
        trackedDistanceKm: odoTrend.totalDistanceTrackedKm,
        costPerKm: roundTwo(summary.totalAmount / odoTrend.totalDistanceTrackedKm),
      })
    }
  }

  // Workshop breakdown
  const workshopMap = new Map<
    string,
    { workshopName: string; visitDates: Set<string>; totalsByCurrency: Record<string, number> }
  >()
  for (const record of records) {
    const name = record.workshopName?.trim()
    if (!name) continue
    const key = name.toLowerCase()
    const entry = workshopMap.get(key) ?? {
      workshopName: name,
      visitDates: new Set<string>(),
      totalsByCurrency: {},
    }
    entry.visitDates.add(`${record.serviceDate}|${record.id}`)
    if (record.costAmount !== null && Number.isFinite(record.costAmount) && record.costAmount >= 0) {
      const code = record.currencyCode?.trim().toUpperCase() || defaultCurrency
      entry.totalsByCurrency[code] = roundTwo(
        (entry.totalsByCurrency[code] ?? 0) + record.costAmount,
      )
    }
    workshopMap.set(key, entry)
  }

  const workshops: WorkshopSummary[] = [...workshopMap.values()]
    .map((entry) => ({
      workshopName: entry.workshopName,
      visitCount: entry.visitDates.size,
      totalsByCurrency: entry.totalsByCurrency,
    }))
    .sort((a, b) => b.visitCount - a.visitCount || a.workshopName.localeCompare(b.workshopName))
    .slice(0, 8)

  // Repeated component replacement patterns (2+ completed entries within 365 days)
  const byComponent = new Map<string, { label: string; dates: string[] }>()
  for (const record of completedRecords) {
    const key = record.maintenanceScheduleId
      ? `sched:${record.maintenanceScheduleId}`
      : `title:${record.title.trim().toLowerCase()}`
    const existing = byComponent.get(key) ?? { label: record.title.trim(), dates: [] }
    existing.dates.push(record.serviceDate)
    byComponent.set(key, existing)
  }

  const repeatedReplacements: RepeatedReplacementPattern[] = []
  for (const [key, group] of byComponent.entries()) {
    if (group.dates.length < 2) continue
    const sortedDates = [...group.dates].sort()
    const latestDate = parseISO(sortedDates[sortedDates.length - 1])
    if (!isValid(latestDate)) continue
    const within12Months = sortedDates.filter((d) => {
      const parsed = parseISO(d)
      return isValid(parsed) && differenceInCalendarDays(latestDate, parsed) <= 365
    })
    if (within12Months.length >= 2) {
      repeatedReplacements.push({
        key,
        label: group.label,
        countIn12Months: within12Months.length,
        totalCount: sortedDates.length,
        dates: sortedDates.slice(-5).reverse(),
      })
    }
  }
  repeatedReplacements.sort(
    (a, b) => b.countIn12Months - a.countIn12Months || a.label.localeCompare(b.label),
  )

  // Missing maintenance records & gaps
  const unknownSchedules = evaluatedSchedules.filter((item) => item.status === 'unknown')
  const recordsMissingOdometerCount = records.filter((r) => r.odometerKm === null).length
  const recordsMissingCostCount = records.filter((r) => r.costAmount === null).length

  // Factual OBD-II observations (never claiming diagnostic certainty)
  const obdObservations: ObdObservation[] = []
  for (const session of obdSessions) {
    if (session.dtcCodes.length > 0) {
      obdObservations.push({
        sessionId: session.id,
        recordedAt: session.recordedAt,
        kind: 'dtc',
        detail: session.dtcCodes.join(', '),
      })
    }
    const maxCoolant = session.summaryMetrics.coolantTempC?.max
    if (maxCoolant !== undefined && maxCoolant >= 105) {
      obdObservations.push({
        sessionId: session.id,
        recordedAt: session.recordedAt,
        kind: 'coolant_high',
        detail: `${maxCoolant} °C`,
      })
    }
    const ltft = session.summaryMetrics.ltftPercent
    if (ltft && (Math.abs(ltft.max) >= 10 || Math.abs(ltft.min) >= 10)) {
      obdObservations.push({
        sessionId: session.id,
        recordedAt: session.recordedAt,
        kind: 'fuel_trim_elevated',
        detail: `${ltft.min}% to ${ltft.max}%`,
      })
    }
  }

  return {
    totalRecords: records.length,
    completedRecords: completedRecords.length,
    receiptCoveragePercent,
    averageDaysBetweenServices,
    trackedDistanceKm: odoTrend.totalDistanceTrackedKm,
    averageMonthlyKm: odoTrend.averageMonthlyKm,
    costPerKmByCurrency,
    workshops,
    repeatedReplacements,
    unknownSchedules,
    recordsMissingOdometerCount,
    recordsMissingCostCount,
    obdObservations,
  }
}
