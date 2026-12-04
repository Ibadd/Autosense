import { describe, expect, it } from 'vitest'
import {
  buildMaintenanceStatusSummary,
  buildMonthlyExpenseChartData,
  buildOdometerTrendSummary,
  filterExpenseRecords,
  filterMaintenanceRecords,
  filterMaintenanceSchedules,
} from '@/lib/analytics'
import type { EvaluatedSchedule } from '@/lib/maintenance-engine'
import type { MaintenanceRecord, OdometerReading } from '@/types/domain'

function makeReading(
  id: string,
  readingDate: string,
  odometerKm: number,
): OdometerReading {
  return {
    id,
    ownerId: 'u1',
    vehicleId: 'v1',
    readingDate,
    odometerKm,
    source: 'manual',
    maintenanceRecordId: null,
    notes: null,
    createdAt: `${readingDate}T00:00:00Z`,
  }
}

function makeRecord(overrides: Partial<MaintenanceRecord> = {}): MaintenanceRecord {
  return {
    id: overrides.id ?? 'r1',
    ownerId: 'u1',
    vehicleId: 'v1',
    maintenanceScheduleId: null,
    serviceDate: '2026-10-15',
    odometerKm: 50000,
    title: 'Engine Oil Change',
    category: 'Engine',
    description: 'Shell Helix 10W-40',
    workshopName: 'AutoCare Workshop',
    costAmount: 450000,
    currencyCode: 'IDR',
    isCompleted: true,
    receiptPath: null,
    notes: null,
    createdAt: '2026-10-15T00:00:00Z',
    updatedAt: '2026-10-15T00:00:00Z',
    ...overrides,
  }
}

function makeEvaluatedSchedule(
  id: string,
  itemName: string,
  status: EvaluatedSchedule['status'],
  category: string | null = 'Engine',
): EvaluatedSchedule {
  return {
    schedule: {
      id,
      ownerId: 'u1',
      vehicleId: 'v1',
      itemName,
      category,
      intervalKm: 5000,
      intervalMonths: 6,
      dueSoonThresholdKm: 500,
      dueSoonThresholdDays: 30,
      baselineLastServiceDate: null,
      baselineLastServiceOdometerKm: null,
      scheduleSourceNote: 'Owner manual',
      isActive: status !== 'inactive',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    status,
    effectiveLastServiceDate: null,
    effectiveLastServiceOdometerKm: null,
    baselineSource: 'none',
    mileage: {
      status: 'missing_data',
      intervalKm: 5000,
      thresholdKm: 500,
      lastServiceOdometerKm: null,
      nextDueOdometerKm: null,
      remainingKm: null,
      missingReason: null,
    },
    time: {
      status: 'missing_data',
      intervalMonths: 6,
      thresholdDays: 30,
      lastServiceDate: null,
      nextDueDate: null,
      remainingDays: null,
      missingReason: null,
    },
    missingDataReasons: [],
  }
}

describe('buildMaintenanceStatusSummary', () => {
  it('computes non-zero slices and up-to-date percentage across tracked active schedules', () => {
    const summary = buildMaintenanceStatusSummary({
      total: 6,
      overdue: 1,
      due: 0,
      dueSoon: 1,
      upToDate: 2,
      unknown: 1,
      inactive: 1,
    })

    expect(summary.slices.map((s) => s.status)).toEqual([
      'overdue',
      'due_soon',
      'up_to_date',
      'unknown',
      'inactive',
    ])
    expect(summary.activeSchedules).toBe(5)
    expect(summary.attentionCount).toBe(2)
    expect(summary.trackedActiveCount).toBe(4)
    expect(summary.upToDatePercent).toBe(50)
  })

  it('returns null readiness when no active schedules have calculable status', () => {
    const summary = buildMaintenanceStatusSummary({
      total: 2,
      overdue: 0,
      due: 0,
      dueSoon: 0,
      upToDate: 0,
      unknown: 1,
      inactive: 1,
    })
    expect(summary.upToDatePercent).toBeNull()
  })
})

describe('buildOdometerTrendSummary', () => {
  it('sorts chronologically, deduplicates same-day readings, and computes monthly average', () => {
    const summary = buildOdometerTrendSummary([
      makeReading('3', '2026-03-01', 63000),
      makeReading('1', '2026-01-01', 60000),
      makeReading('2', '2026-01-01', 60100),
    ])

    expect(summary.points).toHaveLength(2)
    expect(summary.points[0].odometerKm).toBe(60100)
    expect(summary.points[1].odometerKm).toBe(63000)
    expect(summary.totalDistanceTrackedKm).toBe(2900)
    expect(summary.daySpan).toBe(59)
    expect(summary.averageMonthlyKm).toBe(Math.round((2900 / 59) * 30.4375))
  })

  it('does not invent averages for a single reading or very short spans', () => {
    const single = buildOdometerTrendSummary([makeReading('1', '2026-03-01', 60000)])
    expect(single.totalDistanceTrackedKm).toBeNull()
    expect(single.averageMonthlyKm).toBeNull()

    const shortSpan = buildOdometerTrendSummary([
      makeReading('1', '2026-03-01', 60000),
      makeReading('2', '2026-03-03', 60120),
    ])
    expect(shortSpan.totalDistanceTrackedKm).toBe(120)
    expect(shortSpan.averageMonthlyKm).toBeNull()
  })
})

describe('buildMonthlyExpenseChartData', () => {
  it('sorts ascending and caps to the most recent maxMonths', () => {
    const data = buildMonthlyExpenseChartData(
      [
        { month: '2026-05', total: 500, count: 1 },
        { month: '2026-02', total: 200, count: 1 },
        { month: '2026-04', total: 400, count: 2 },
        { month: '2026-03', total: 300, count: 1 },
        { month: 'Unknown', total: 100, count: 1 },
      ],
      3,
    )

    expect(data.map((d) => d.month)).toEqual(['2026-03', '2026-04', '2026-05'])
  })
})

describe('filterMaintenanceSchedules', () => {
  it('filters by status, category, and search text', () => {
    const items = [
      makeEvaluatedSchedule('1', 'Engine Oil', 'overdue', 'Engine'),
      makeEvaluatedSchedule('2', 'Brake Fluid', 'due_soon', 'Brakes'),
      makeEvaluatedSchedule('3', 'Air Filter', 'up_to_date', 'Engine'),
    ]

    expect(
      filterMaintenanceSchedules(items, { status: 'attention', query: '', category: '' }).map(
        (i) => i.schedule.id,
      ),
    ).toEqual(['1', '2'])

    expect(
      filterMaintenanceSchedules(items, {
        status: 'all',
        query: 'oil',
        category: 'Engine',
      }).map((i) => i.schedule.id),
    ).toEqual(['1'])
  })
})

describe('filterMaintenanceRecords', () => {
  it('filters by date range, completion, receipt, category, search, and sorts by cost', () => {
    const records = [
      makeRecord({
        id: 'r1',
        serviceDate: '2026-01-10',
        title: 'Engine Oil',
        costAmount: 300000,
        receiptPath: 'u1/v1/r1.pdf',
      }),
      makeRecord({
        id: 'r2',
        serviceDate: '2026-06-15',
        title: 'Brake Pads',
        category: 'Brakes',
        costAmount: 850000,
        isCompleted: false,
      }),
      makeRecord({
        id: 'r3',
        serviceDate: '2026-10-20',
        title: 'Oil Filter',
        costAmount: 120000,
        receiptPath: 'u1/v1/r3.jpg',
      }),
    ]

    const result = filterMaintenanceRecords(records, {
      query: 'oil',
      category: 'Engine',
      dateFrom: '2026-01-01',
      dateTo: '2026-12-31',
      completion: 'completed',
      receipt: 'with_receipt',
      sortBy: 'cost_desc',
    })

    expect(result.map((r) => r.id)).toEqual(['r1', 'r3'])
  })
})

describe('filterExpenseRecords', () => {
  it('filters expenses by period preset, category, and query', () => {
    const ref = new Date(2026, 11, 4) // 2026-12-04
    const records = [
      makeRecord({ id: 'old', serviceDate: '2025-05-01', title: 'Coolant Flush', category: 'Cooling' }),
      makeRecord({ id: 'mid', serviceDate: '2026-07-10', title: 'Brake Fluid', category: 'Brakes' }),
      makeRecord({ id: 'recent', serviceDate: '2026-11-20', title: 'Engine Oil', category: 'Engine' }),
    ]

    expect(
      filterExpenseRecords(records, {
        period: 'last_3_months',
        category: '',
        query: '',
        referenceDate: ref,
      }).map((r) => r.id),
    ).toEqual(['recent'])

    expect(
      filterExpenseRecords(records, {
        period: 'this_year',
        category: 'Brakes',
        query: 'brake',
        referenceDate: ref,
      }).map((r) => r.id),
    ).toEqual(['mid'])
  })
})
