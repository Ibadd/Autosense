import { describe, expect, it } from 'vitest'
import {
  evaluateMaintenanceSchedule,
  evaluateVehicleSchedules,
} from '@/lib/maintenance-engine'
import type { MaintenanceRecord, MaintenanceSchedule } from '@/types/domain'

function makeSchedule(overrides: Partial<MaintenanceSchedule> = {}): MaintenanceSchedule {
  return {
    id: overrides.id ?? 'sched-1',
    ownerId: 'user-1',
    vehicleId: 'veh-1',
    itemName: overrides.itemName ?? 'Engine oil',
    category: overrides.category ?? 'Fluids',
    intervalKm: overrides.intervalKm !== undefined ? overrides.intervalKm : 5000,
    intervalMonths: overrides.intervalMonths !== undefined ? overrides.intervalMonths : null,
    dueSoonThresholdKm:
      overrides.dueSoonThresholdKm !== undefined ? overrides.dueSoonThresholdKm : 500,
    dueSoonThresholdDays:
      overrides.dueSoonThresholdDays !== undefined ? overrides.dueSoonThresholdDays : 14,
    baselineLastServiceDate:
      overrides.baselineLastServiceDate !== undefined ? overrides.baselineLastServiceDate : null,
    baselineLastServiceOdometerKm:
      overrides.baselineLastServiceOdometerKm !== undefined
        ? overrides.baselineLastServiceOdometerKm
        : 50000,
    scheduleSourceNote: null,
    isActive: overrides.isActive !== undefined ? overrides.isActive : true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

function makeRecord(overrides: Partial<MaintenanceRecord> = {}): MaintenanceRecord {
  return {
    id: overrides.id ?? 'rec-1',
    ownerId: 'user-1',
    vehicleId: overrides.vehicleId ?? 'veh-1',
    maintenanceScheduleId:
      overrides.maintenanceScheduleId !== undefined ? overrides.maintenanceScheduleId : 'sched-1',
    serviceDate: overrides.serviceDate ?? '2026-06-01',
    odometerKm: overrides.odometerKm !== undefined ? overrides.odometerKm : 55000,
    title: overrides.title ?? 'Engine oil change',
    category: overrides.category ?? 'Fluids',
    description: null,
    workshopName: null,
    costAmount: overrides.costAmount !== undefined ? overrides.costAmount : 100,
    currencyCode: 'USD',
    isCompleted: overrides.isCompleted !== undefined ? overrides.isCompleted : true,
    receiptPath: null,
    notes: null,
    createdAt: overrides.createdAt ?? '2026-06-01T10:00:00Z',
    updatedAt: overrides.updatedAt ?? '2026-06-01T10:00:00Z',
  }
}

describe('evaluateMaintenanceSchedule — mileage boundaries', () => {
  const schedule = makeSchedule({
    intervalKm: 5000,
    intervalMonths: null,
    dueSoonThresholdKm: 500,
    baselineLastServiceOdometerKm: 50000,
  })

  it('marks Up to Date when remaining mileage is strictly above due-soon threshold', () => {
    const result = evaluateMaintenanceSchedule(schedule, [], 54499, { today: '2026-06-01' })
    expect(result.status).toBe('up_to_date')
    expect(result.mileage.nextDueOdometerKm).toBe(55000)
    expect(result.mileage.remainingKm).toBe(501)
  })

  it('marks Due Soon at exact due-soon threshold boundary and at 1 km remaining', () => {
    const atThreshold = evaluateMaintenanceSchedule(schedule, [], 54500, { today: '2026-06-01' })
    expect(atThreshold.status).toBe('due_soon')
    expect(atThreshold.mileage.remainingKm).toBe(500)

    const atOneKm = evaluateMaintenanceSchedule(schedule, [], 54999, { today: '2026-06-01' })
    expect(atOneKm.status).toBe('due_soon')
    expect(atOneKm.mileage.remainingKm).toBe(1)
  })

  it('marks Due when remaining mileage is exactly 0', () => {
    const result = evaluateMaintenanceSchedule(schedule, [], 55000, { today: '2026-06-01' })
    expect(result.status).toBe('due')
    expect(result.mileage.remainingKm).toBe(0)
  })

  it('marks Overdue when remaining mileage is negative', () => {
    const result = evaluateMaintenanceSchedule(schedule, [], 55001, { today: '2026-06-01' })
    expect(result.status).toBe('overdue')
    expect(result.mileage.remainingKm).toBe(-1)
  })
})

describe('evaluateMaintenanceSchedule — time boundaries & calendar math', () => {
  const schedule = makeSchedule({
    intervalKm: null,
    intervalMonths: 6,
    dueSoonThresholdDays: 14,
    baselineLastServiceDate: '2026-01-31',
    baselineLastServiceOdometerKm: null,
  })

  it('clamps end-of-month dates cleanly (Jan 31 + 1 month -> Feb 28)', () => {
    const monthly = makeSchedule({
      intervalKm: null,
      intervalMonths: 1,
      dueSoonThresholdDays: 5,
      baselineLastServiceDate: '2026-01-31',
      baselineLastServiceOdometerKm: null,
    })
    const result = evaluateMaintenanceSchedule(monthly, [], null, { today: '2026-02-20' })
    expect(result.time.nextDueDate).toBe('2026-02-28')
    expect(result.time.remainingDays).toBe(8)
    expect(result.status).toBe('up_to_date')
  })

  it('evaluates up_to_date, due_soon, due, and overdue time boundaries accurately', () => {
    expect(
      evaluateMaintenanceSchedule(schedule, [], null, { today: '2026-07-16' }).status,
    ).toBe('up_to_date') // 15 days left
    expect(
      evaluateMaintenanceSchedule(schedule, [], null, { today: '2026-07-17' }).status,
    ).toBe('due_soon') // 14 days left
    expect(
      evaluateMaintenanceSchedule(schedule, [], null, { today: '2026-07-31' }).status,
    ).toBe('due') // 0 days left
    expect(
      evaluateMaintenanceSchedule(schedule, [], null, { today: '2026-08-01' }).status,
    ).toBe('overdue') // -1 day
  })
})

describe('evaluateMaintenanceSchedule — dual intervals, records, and missing data', () => {
  it('becomes due/overdue when either mileage OR time threshold is reached', () => {
    const dual = makeSchedule({
      intervalKm: 10000,
      intervalMonths: 6,
      dueSoonThresholdKm: 500,
      dueSoonThresholdDays: 14,
      baselineLastServiceDate: '2026-01-01',
      baselineLastServiceOdometerKm: 50000,
    })

    // Mileage up to date (52000 / 60000), but time overdue (2026-07-05 > 2026-07-01)
    const timeOverdue = evaluateMaintenanceSchedule(dual, [], 52000, { today: '2026-07-05' })
    expect(timeOverdue.status).toBe('overdue')

    // Time up to date (2026-03-01), but mileage due soon (59600 / 60000)
    const kmSoon = evaluateMaintenanceSchedule(dual, [], 59600, { today: '2026-03-01' })
    expect(kmSoon.status).toBe('due_soon')
  })

  it('never marks mileage-only schedule as up_to_date when current odometer is missing', () => {
    const schedule = makeSchedule({ intervalKm: 5000, intervalMonths: null })
    const result = evaluateMaintenanceSchedule(schedule, [], null, { today: '2026-06-01' })
    expect(result.status).toBe('unknown')
    expect(result.missingDataReasons.length).toBeGreaterThan(0)
  })

  it('handles missing last-service baseline honestly as unknown', () => {
    const schedule = makeSchedule({
      intervalKm: 5000,
      intervalMonths: 6,
      baselineLastServiceDate: null,
      baselineLastServiceOdometerKm: null,
    })
    const result = evaluateMaintenanceSchedule(schedule, [], 60000, { today: '2026-06-01' })
    expect(result.status).toBe('unknown')
    expect(result.missingDataReasons).toHaveLength(2)
  })

  it('exposes missing-data warning when one dual interval is evaluable and the other lacks odometer', () => {
    const dual = makeSchedule({
      intervalKm: 10000,
      intervalMonths: 6,
      baselineLastServiceDate: '2026-04-01',
      baselineLastServiceOdometerKm: 50000,
    })
    const result = evaluateMaintenanceSchedule(dual, [], null, { today: '2026-06-01' })
    expect(result.status).toBe('up_to_date')
    expect(result.missingDataReasons).toContain('Current vehicle odometer reading is missing.')
  })

  it('uses latest completed linked service record over manual baseline and recalculates on edit', () => {
    const schedule = makeSchedule({
      intervalKm: 5000,
      intervalMonths: 6,
      baselineLastServiceDate: '2025-01-01',
      baselineLastServiceOdometerKm: 40000,
    })

    const records = [
      makeRecord({ id: 'old', serviceDate: '2025-07-01', odometerKm: 45000 }),
      makeRecord({ id: 'latest', serviceDate: '2026-01-01', odometerKm: 50000 }),
      makeRecord({ id: 'draft', serviceDate: '2026-05-01', odometerKm: 54000, isCompleted: false }),
    ]

    const beforeEdit = evaluateMaintenanceSchedule(schedule, records, 53000, {
      today: '2026-04-01',
    })
    expect(beforeEdit.baselineSource).toBe('service_record')
    expect(beforeEdit.effectiveLastServiceOdometerKm).toBe(50000)
    expect(beforeEdit.mileage.nextDueOdometerKm).toBe(55000)
    expect(beforeEdit.status).toBe('up_to_date')

    // After editing the latest record's mileage down to 47000, schedule becomes overdue at 53000
    const editedRecords = records.map((r) => (r.id === 'latest' ? { ...r, odometerKm: 47000 } : r))
    const afterEdit = evaluateMaintenanceSchedule(schedule, editedRecords, 53000, {
      today: '2026-04-01',
    })
    expect(afterEdit.mileage.nextDueOdometerKm).toBe(52000)
    expect(afterEdit.status).toBe('overdue')
  })

  it('returns inactive for disabled schedules even when overdue', () => {
    const disabled = makeSchedule({ isActive: false, baselineLastServiceOdometerKm: 10000 })
    const result = evaluateMaintenanceSchedule(disabled, [], 99999, { today: '2026-06-01' })
    expect(result.status).toBe('inactive')
  })

  it('returns unknown when active schedule has neither mileage nor time interval configured', () => {
    const noInterval = makeSchedule({ intervalKm: null, intervalMonths: null })
    const result = evaluateMaintenanceSchedule(noInterval, [], 50000, { today: '2026-06-01' })
    expect(result.status).toBe('unknown')
  })
})

describe('evaluateVehicleSchedules — sorting and summary counts', () => {
  it('sorts by urgency and tallies every status bucket', () => {
    const schedules = [
      makeSchedule({ id: 'ok', itemName: 'Coolant', baselineLastServiceOdometerKm: 58000, intervalKm: 20000 }),
      makeSchedule({ id: 'overdue', itemName: 'Engine oil', baselineLastServiceOdometerKm: 50000, intervalKm: 5000 }),
      makeSchedule({ id: 'due', itemName: 'Air filter', baselineLastServiceOdometerKm: 50000, intervalKm: 10000 }),
      makeSchedule({ id: 'soon', itemName: 'Brake fluid', baselineLastServiceOdometerKm: 50300, intervalKm: 10000 }),
      makeSchedule({ id: 'unknown', itemName: 'Timing belt', baselineLastServiceOdometerKm: null, intervalKm: 80000 }),
      makeSchedule({ id: 'inactive', itemName: 'Cabin filter', isActive: false }),
    ]

    const { items, counts } = evaluateVehicleSchedules(schedules, [], 60000, {
      today: '2026-06-01',
    })

    expect(items.map((item) => item.schedule.id)).toEqual([
      'overdue',
      'due',
      'soon',
      'unknown',
      'ok',
      'inactive',
    ])
    expect(counts).toEqual({
      total: 6,
      overdue: 1,
      due: 1,
      dueSoon: 1,
      upToDate: 1,
      unknown: 1,
      inactive: 1,
    })
  })
})
