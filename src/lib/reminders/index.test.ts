import { describe, expect, it } from 'vitest'
import {
  buildMaintenanceCalendarIcs,
  buildMaintenanceReminders,
} from '@/lib/reminders'
import type { EvaluatedSchedule } from '@/lib/maintenance-engine'

function makeEvaluated(
  id: string,
  itemName: string,
  status: EvaluatedSchedule['status'],
  nextDueDate: string | null,
  nextDueOdometerKm: number | null,
): EvaluatedSchedule {
  return {
    schedule: {
      id,
      ownerId: 'u1',
      vehicleId: 'v1',
      itemName,
      category: 'Fluids',
      intervalKm: 5000,
      intervalMonths: 6,
      dueSoonThresholdKm: 500,
      dueSoonThresholdDays: 14,
      baselineLastServiceDate: null,
      baselineLastServiceOdometerKm: null,
      scheduleSourceNote: null,
      isActive: status !== 'inactive',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    status,
    effectiveLastServiceDate: null,
    effectiveLastServiceOdometerKm: null,
    baselineSource: 'none',
    mileage: {
      status: 'due_soon',
      intervalKm: 5000,
      thresholdKm: 500,
      lastServiceOdometerKm: null,
      nextDueOdometerKm,
      remainingKm: 200,
      missingReason: null,
    },
    time: {
      status: 'due_soon',
      intervalMonths: 6,
      thresholdDays: 14,
      lastServiceDate: null,
      nextDueDate,
      remainingDays: 5,
      missingReason: null,
    },
    missingDataReasons: [],
  }
}

describe('maintenance reminders & .ics export', () => {
  it('filters to overdue, due, and due_soon items only', () => {
    const reminders = buildMaintenanceReminders([
      makeEvaluated('s1', 'Engine Oil', 'overdue', '2026-11-30', 85000),
      makeEvaluated('s2', 'Air Filter', 'up_to_date', '2027-05-01', 95000),
      makeEvaluated('s3', 'Battery', 'due_soon', '2026-12-10', null),
      makeEvaluated('s4', 'Coolant', 'unknown', null, null),
    ])

    expect(reminders.map((r) => r.scheduleId)).toEqual(['s1', 's3'])
  })

  it('generates valid RFC-5545 calendar events for dated reminders', () => {
    const reminders = buildMaintenanceReminders([
      makeEvaluated('s1', 'Engine Oil', 'due_soon', '2026-12-10', 85000),
      makeEvaluated('s2', 'Brake Pads', 'overdue', null, 84000),
    ])

    const ics = buildMaintenanceCalendarIcs(reminders, 'Noir', new Date('2026-12-05T00:00:00Z'))
    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain('DTSTART;VALUE=DATE:20261210')
    expect(ics).toContain('DTEND;VALUE=DATE:20261211')
    expect(ics).toContain('SUMMARY:Noir: Engine Oil (due soon)')
    expect(ics).not.toContain('Brake Pads')
    expect(ics).toContain('END:VCALENDAR')
  })
})
