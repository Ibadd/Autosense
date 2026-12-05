import { describe, expect, it } from 'vitest'
import { buildVehicleInsightsReport } from '@/lib/insights'
import type { EvaluatedSchedule } from '@/lib/maintenance-engine'
import type {
  MaintenanceRecord,
  ObdImportSession,
  OdometerReading,
} from '@/types/domain'

function makeRecord(overrides: Partial<MaintenanceRecord> = {}): MaintenanceRecord {
  return {
    id: overrides.id ?? 'r1',
    ownerId: 'u1',
    vehicleId: 'v1',
    maintenanceScheduleId: null,
    serviceDate: '2026-06-01',
    odometerKm: 50000,
    title: 'Engine Oil Change',
    category: 'Fluids',
    description: null,
    workshopName: 'Bengkel Maju',
    costAmount: 500000,
    currencyCode: 'IDR',
    isCompleted: true,
    receiptPath: 'u1/v1/r1/rcpt.jpg',
    notes: null,
    createdAt: '2026-06-01T00:00:00Z',
    updatedAt: '2026-06-01T00:00:00Z',
    ...overrides,
  }
}

function makeReading(id: string, readingDate: string, odometerKm: number): OdometerReading {
  return {
    id,
    ownerId: 'u1',
    vehicleId: 'v1',
    maintenanceRecordId: null,
    readingDate,
    odometerKm,
    source: 'manual',
    notes: null,
    createdAt: `${readingDate}T00:00:00Z`,
  }
}

describe('buildVehicleInsightsReport', () => {
  it('computes cost/km, workshop breakdown, repeated replacements, and OBD observations', () => {
    const records: MaintenanceRecord[] = [
      makeRecord({ id: 'r1', serviceDate: '2026-01-10', title: 'Engine Oil Change', costAmount: 400000 }),
      makeRecord({ id: 'r2', serviceDate: '2026-06-10', title: 'Engine Oil Change', costAmount: 450000 }),
      makeRecord({
        id: 'r3',
        serviceDate: '2026-09-10',
        title: 'Brake Pads',
        workshopName: 'Brake Pro',
        costAmount: 650000,
        odometerKm: null,
        receiptPath: null,
      }),
    ]

    const readings: OdometerReading[] = [
      makeReading('o1', '2026-01-01', 50000),
      makeReading('o2', '2026-09-01', 53000),
    ]

    const obdSessions: ObdImportSession[] = [
      {
        id: 'obd1',
        ownerId: 'u1',
        vehicleId: 'v1',
        fileName: 'drive.csv',
        sourceApp: 'Torque',
        recordedAt: '2026-09-15',
        rowCount: 10,
        dtcCodes: ['P0171'],
        summaryMetrics: {
          coolantTempC: { min: 85, avg: 95, max: 108, count: 10 },
          ltftPercent: { min: 4, avg: 11, max: 14.5, count: 10 },
        },
        samples: [],
        notes: null,
        createdAt: '2026-09-15T00:00:00Z',
      },
    ]

    const unknownSchedule = {
      status: 'unknown',
    } as EvaluatedSchedule

    const report = buildVehicleInsightsReport({
      evaluatedSchedules: [unknownSchedule],
      records,
      readings,
      obdSessions,
      defaultCurrency: 'IDR',
    })

    expect(report.totalRecords).toBe(3)
    expect(report.receiptCoveragePercent).toBe(67)
    expect(report.trackedDistanceKm).toBe(3000)
    expect(report.costPerKmByCurrency).toEqual([
      {
        currencyCode: 'IDR',
        totalSpend: 1500000,
        trackedDistanceKm: 3000,
        costPerKm: 500,
      },
    ])
    expect(report.workshops[0].workshopName).toBe('Bengkel Maju')
    expect(report.workshops[0].visitCount).toBe(2)
    expect(report.repeatedReplacements).toHaveLength(1)
    expect(report.repeatedReplacements[0].countIn12Months).toBe(2)
    expect(report.recordsMissingOdometerCount).toBe(1)
    expect(report.unknownSchedules).toHaveLength(1)
    expect(report.obdObservations.map((o) => o.kind)).toEqual([
      'dtc',
      'coolant_high',
      'fuel_trim_elevated',
    ])
  })

  it('omits cost per km when tracked odometer distance is under 100 km', () => {
    const report = buildVehicleInsightsReport({
      evaluatedSchedules: [],
      records: [makeRecord()],
      readings: [makeReading('o1', '2026-01-01', 50000), makeReading('o2', '2026-01-02', 50040)],
      obdSessions: [],
      defaultCurrency: 'IDR',
    })

    expect(report.costPerKmByCurrency).toEqual([])
  })
})
