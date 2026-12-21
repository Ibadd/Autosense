import { describe, expect, it } from 'vitest'
import { filterUnifiedExpenses } from '@/lib/analytics'
import {
  buildUnifiedExpenses,
  calculateMaintenanceExpenses,
  calculateUnifiedExpenses,
} from '@/lib/expense-engine'
import type { MaintenanceRecord, PartPurchase } from '@/types/domain'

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

function makePartPurchase(overrides: Partial<PartPurchase>): PartPurchase {
  return {
    id: overrides.id ?? 'pp-1',
    userId: 'user-1',
    vehicleId: 'veh-1',
    itemName: overrides.itemName ?? 'KYB Shock Absorber',
    category: overrides.category ?? 'spare_part',
    purchaseDate: overrides.purchaseDate ?? '2026-06-15',
    quantity: overrides.quantity ?? 2,
    unitPrice: overrides.unitPrice ?? 400000,
    totalCost: overrides.totalCost ?? 800000,
    currencyCode: overrides.currencyCode ?? 'IDR',
    vendorOrStore: overrides.vendorOrStore !== undefined ? overrides.vendorOrStore : 'Tokopedia',
    brandOrPartNumber:
      overrides.brandOrPartNumber !== undefined ? overrides.brandOrPartNumber : 'KYB-333390',
    notes: overrides.notes ?? null,
    receiptUrl: null,
    linkedServiceRecordId: overrides.linkedServiceRecordId ?? null,
    createdAt: '2026-06-15T00:00:00Z',
    updatedAt: '2026-06-15T00:00:00Z',
  }
}

describe('calculateUnifiedExpenses & filterUnifiedExpenses', () => {
  it('separates workshop vs self-purchased totals, shares, and monthly stacked breakdowns without double-counting linked services', () => {
    const records = [
      makeRecord({
        id: 'r-1',
        serviceDate: '2026-06-10',
        title: 'Shock Installation Labor',
        category: 'Suspension',
        costAmount: 200000,
        currencyCode: 'IDR',
      }),
      makeRecord({
        id: 'r-2',
        serviceDate: '2026-05-05',
        title: 'Oil Change',
        category: 'Fluids',
        costAmount: 500000,
        currencyCode: 'IDR',
      }),
    ]
    const purchases = [
      makePartPurchase({
        id: 'pp-1',
        purchaseDate: '2026-06-08',
        itemName: 'KYB Front Shocks',
        category: 'spare_part',
        totalCost: 800000,
        currencyCode: 'IDR',
        linkedServiceRecordId: 'r-1',
      }),
      makePartPurchase({
        id: 'pp-2',
        purchaseDate: '2026-05-12',
        itemName: 'Wiper Blades',
        category: 'consumable',
        totalCost: 150000,
        currencyCode: 'IDR',
      }),
    ]

    const unified = buildUnifiedExpenses(records, purchases)
    const report = calculateUnifiedExpenses(unified, 'IDR')
    const idr = report.byCurrency.IDR

    expect(idr.totalAmount).toBe(1650000)
    expect(idr.workshopTotal).toBe(700000)
    expect(idr.selfPurchasedTotal).toBe(950000)
    expect(idr.workshopCount).toBe(2)
    expect(idr.selfPurchasedCount).toBe(2)
    expect(idr.recordCount).toBe(4)
    expect(idr.workshopSharePercent).toBe(42.4)
    expect(idr.selfPurchasedSharePercent).toBe(57.6)

    expect(idr.monthlyTotals).toEqual([
      {
        month: '2026-06',
        total: 1000000,
        workshopTotal: 200000,
        selfPurchasedTotal: 800000,
        count: 2,
        workshopCount: 1,
        selfPurchasedCount: 1,
      },
      {
        month: '2026-05',
        total: 650000,
        workshopTotal: 500000,
        selfPurchasedTotal: 150000,
        count: 2,
        workshopCount: 1,
        selfPurchasedCount: 1,
      },
    ])
  })

  it('filters unified expenses by source, period, category, and search query', () => {
    const records = [
      makeRecord({
        id: 'r-1',
        serviceDate: '2026-06-10',
        title: 'Brake Pad Replacement',
        category: 'Brakes',
        workshopName: 'Auto2000',
        costAmount: 300000,
      }),
    ]
    const purchases = [
      makePartPurchase({
        id: 'pp-1',
        purchaseDate: '2026-06-15',
        itemName: 'KYB Shock Absorber',
        category: 'spare_part',
        brandOrPartNumber: 'KYB-333390',
        vendorOrStore: 'Tokopedia',
        totalCost: 800000,
      }),
      makePartPurchase({
        id: 'pp-2',
        purchaseDate: '2025-01-10',
        itemName: 'Old Wiper',
        category: 'consumable',
        vendorOrStore: 'Shopee',
        totalCost: 100000,
      }),
    ]

    const unified = buildUnifiedExpenses(records, purchases)

    const workshopOnly = filterUnifiedExpenses(unified, {
      source: 'workshop',
      period: 'all',
      category: '',
      query: '',
    })
    expect(workshopOnly).toHaveLength(1)
    expect(workshopOnly[0].source).toBe('workshop')

    const selfOnlyThisYear = filterUnifiedExpenses(unified, {
      source: 'self_purchased',
      period: 'this_year',
      category: 'spare_part',
      query: 'kyb-333390',
      referenceDate: new Date('2026-07-01T00:00:00Z'),
    })
    expect(selfOnlyThisYear).toHaveLength(1)
    expect(selfOnlyThisYear[0].title).toBe('KYB Shock Absorber')
  })
})
