import { describe, expect, it } from 'vitest'
import { calculateMaintenanceExpenses } from '@/lib/expense-engine'
import type { MaintenanceRecord } from '@/types/domain'

function makeRecord(overrides: Partial<MaintenanceRecord>): MaintenanceRecord {
  return {
    id: overrides.id ?? 'rec-1',
    ownerId: 'user-1',
    vehicleId: 'veh-1',
    maintenanceScheduleId: null,
    serviceDate: overrides.serviceDate ?? '2026-06-10',
    odometerKm: 50000,
    title: overrides.title ?? 'Service',
    category: overrides.category !== undefined ? overrides.category : 'Fluids',
    description: null,
    workshopName: null,
    costAmount: overrides.costAmount !== undefined ? overrides.costAmount : 100,
    currencyCode: overrides.currencyCode !== undefined ? overrides.currencyCode : 'IDR',
    isCompleted: true,
    receiptPath: null,
    notes: null,
    createdAt: '2026-06-10T00:00:00Z',
    updatedAt: '2026-06-10T00:00:00Z',
  }
}

describe('calculateMaintenanceExpenses', () => {
  it('calculates totals, monthly sums, category breakdown, and averages accurately', () => {
    const records = [
      makeRecord({ id: '1', serviceDate: '2026-05-02', category: 'Fluids', costAmount: 450000, currencyCode: 'IDR' }),
      makeRecord({ id: '2', serviceDate: '2026-06-12', category: 'Brakes', costAmount: 300000, currencyCode: 'IDR' }),
      makeRecord({ id: '3', serviceDate: '2026-06-25', category: 'Fluids', costAmount: 250000, currencyCode: 'IDR' }),
      makeRecord({ id: '4', serviceDate: '2026-06-28', category: null, costAmount: null, currencyCode: 'IDR' }),
    ]

    const report = calculateMaintenanceExpenses(records, 'IDR')

    expect(report.currencies).toEqual(['IDR'])
    expect(report.recordsWithoutCostCount).toBe(1)

    const idr = report.byCurrency.IDR
    expect(idr.totalAmount).toBe(1000000)
    expect(idr.recordCount).toBe(3)
    expect(idr.averageAmount).toBe(333333.33)
    expect(idr.monthlyTotals).toEqual([
      { month: '2026-06', total: 550000, count: 2 },
      { month: '2026-05', total: 450000, count: 1 },
    ])
    expect(idr.categoryBreakdown).toEqual([
      { category: 'Fluids', total: 700000, count: 2, average: 350000, sharePercent: 70 },
      { category: 'Brakes', total: 300000, count: 1, average: 300000, sharePercent: 30 },
    ])
  })

  it('keeps mixed currencies separate instead of summing incompatible amounts', () => {
    const records = [
      makeRecord({ id: '1', costAmount: 500000, currencyCode: 'IDR' }),
      makeRecord({ id: '2', costAmount: 75.5, currencyCode: 'USD' }),
    ]

    const report = calculateMaintenanceExpenses(records, 'USD')

    expect(report.currencies).toEqual(['USD', 'IDR'])
    expect(report.byCurrency.USD.totalAmount).toBe(75.5)
    expect(report.byCurrency.IDR.totalAmount).toBe(500000)
  })
})
