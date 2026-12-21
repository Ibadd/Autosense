import { describe, expect, it } from 'vitest'
import { calculateMaintenanceExpenses } from '@/lib/expense-engine'
import { buildVehicleDossierHtml, buildVehicleDossierJson } from '@/lib/export/dossier'
import { evaluateVehicleSchedules } from '@/lib/maintenance-engine'
import type { MaintenanceRecord, Vehicle } from '@/types/domain'

describe('Vehicle service dossier export', () => {
  const vehicle: Vehicle = {
    id: 'v-1',
    ownerId: 'u-1',
    make: 'Toyota',
    model: 'Corolla <script>alert(1)</script>',
    modelYear: 2019,
    nickname: null,
    licensePlate: 'B 1234 XYZ',
    variant: 'Altis',
    engine: '1.8L',
    transmission: 'CVT',
    fuelType: 'Gasoline',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }

  const records: MaintenanceRecord[] = [
    {
      id: 'r-1',
      ownerId: 'u-1',
      vehicleId: 'v-1',
      maintenanceScheduleId: null,
      serviceDate: '2026-11-15',
      odometerKm: 55000,
      title: 'Engine Oil & Filter',
      category: 'Fluids & Filters',
      description: '0W-20 synthetic',
      workshopName: 'Auto2000',
      costAmount: 650000,
      currencyCode: 'IDR',
      isCompleted: true,
      receiptPath: null,
      notes: null,
      createdAt: '2026-11-15T00:00:00Z',
      updatedAt: '2026-11-15T00:00:00Z',
    },
  ]

  it('escapes HTML safely and includes service records and disclaimer', () => {
    const evalResult = evaluateVehicleSchedules([], records, 55000)
    const expenseReport = calculateMaintenanceExpenses(records, 'IDR')

    const html = buildVehicleDossierHtml({
      vehicle,
      readings: [
        {
          id: 'o-1',
          ownerId: 'u-1',
          vehicleId: 'v-1',
          maintenanceRecordId: null,
          readingDate: '2026-11-15',
          odometerKm: 55000,
          source: 'manual',
          notes: null,
          createdAt: '2026-11-15T00:00:00Z',
        },
      ],
      evaluatedSchedules: evalResult.items,
      records,
      expenseReport,
      obdSessions: [],
      diagnosticSessions: [],
      language: 'en',
      generatedAtIso: '2026-12-06T09:00:00Z',
    })

    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('Engine Oil &amp; Filter')
    expect(html).toContain('professional mechanical inspection')
  })

  it('produces valid portable JSON backup payload', () => {
    const evalResult = evaluateVehicleSchedules([], records, 55000)
    const expenseReport = calculateMaintenanceExpenses(records, 'IDR')
    const json = buildVehicleDossierJson({
      vehicle,
      readings: [],
      evaluatedSchedules: evalResult.items,
      records,
      expenseReport,
      obdSessions: [],
      diagnosticSessions: [],
      language: 'id',
      generatedAtIso: '2026-12-06T09:00:00Z',
    })

    const parsed = JSON.parse(json) as {
      format: string
      maintenanceRecords: unknown[]
      expenseTotalsByCurrency: Array<{ currencyCode: string; totalAmount: number }>
    }
    expect(parsed.format).toBe('autosense-vehicle-dossier-v1')
    expect(parsed.maintenanceRecords).toHaveLength(1)
    expect(parsed.expenseTotalsByCurrency[0]).toMatchObject({
      currencyCode: 'IDR',
      totalAmount: 650000,
    })
  })

  it('includes self-purchased parts and workshop vs self-purchased totals in HTML and JSON exports', () => {
    const evalResult = evaluateVehicleSchedules([], records, 55000)
    const expenseReport = calculateMaintenanceExpenses(records, 'IDR')
    const partPurchases = [
      {
        id: 'pp-1',
        userId: 'u-1',
        vehicleId: 'v-1',
        itemName: 'KYB Shock Absorber',
        category: 'spare_part' as const,
        purchaseDate: '2026-11-10',
        quantity: 2,
        unitPrice: 450000,
        totalCost: 900000,
        currencyCode: 'IDR',
        vendorOrStore: 'Tokopedia Official',
        brandOrPartNumber: 'KYB-333390',
        notes: 'Front pair',
        receiptUrl: null,
        linkedServiceRecordId: 'r-1',
        createdAt: '2026-11-10T00:00:00Z',
        updatedAt: '2026-11-10T00:00:00Z',
      },
    ]

    const html = buildVehicleDossierHtml({
      vehicle,
      readings: [],
      evaluatedSchedules: evalResult.items,
      records,
      partPurchases,
      expenseReport,
      obdSessions: [],
      diagnosticSessions: [],
      language: 'en',
      generatedAtIso: '2026-12-06T09:00:00Z',
    })
    expect(html).toContain('Self-Purchased Parts &amp; Items')
    expect(html).toContain('KYB Shock Absorber (KYB-333390)')
    expect(html).toContain('Tokopedia Official')

    const json = buildVehicleDossierJson({
      vehicle,
      readings: [],
      evaluatedSchedules: evalResult.items,
      records,
      partPurchases,
      expenseReport,
      obdSessions: [],
      diagnosticSessions: [],
      language: 'en',
      generatedAtIso: '2026-12-06T09:00:00Z',
    })
    const parsed = JSON.parse(json) as {
      partPurchases: Array<{ itemName: string }>
      expenseTotalsByCurrency: Array<{
        currencyCode: string
        totalAmount: number
        workshopTotal: number
        selfPurchasedTotal: number
      }>
    }
    expect(parsed.partPurchases).toHaveLength(1)
    expect(parsed.partPurchases[0].itemName).toBe('KYB Shock Absorber')
    expect(parsed.expenseTotalsByCurrency[0]).toMatchObject({
      currencyCode: 'IDR',
      totalAmount: 1550000,
      workshopTotal: 650000,
      selfPurchasedTotal: 900000,
    })
  })
})
