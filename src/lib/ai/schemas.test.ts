import { describe, expect, it } from 'vitest'
import {
  buildRecordDraftFromExtraction,
  matchScheduleDeterministically,
  parseReceiptExtraction,
  parseSmartServiceExtraction,
} from '@/lib/ai/schemas'

const sampleSchedules = [
  { id: 'sched-oil', itemName: 'Engine oil', isActive: true },
  { id: 'sched-brake', itemName: 'Brake fluid', isActive: true },
  { id: 'sched-old', itemName: 'Engine oil', isActive: false },
]

describe('parseSmartServiceExtraction', () => {
  it('parses valid structured output and reports missing date and odometer honestly', () => {
    const extraction = parseSmartServiceExtraction(
      {
        title: 'Engine oil and oil filter replacement',
        category: 'fluids',
        description: 'Shell Helix HX6 10W-40 and oil filter',
        workshopName: null,
        serviceDate: null,
        odometerKm: null,
        costAmount: 450000,
        currencyCode: 'idr',
        notes: null,
        suggestedScheduleId: null,
        warnings: ['Combined cost covers both engine oil and oil filter.'],
      },
      sampleSchedules,
      'IDR',
    )

    expect(extraction.title).toBe('Engine oil and oil filter replacement')
    expect(extraction.category).toBe('Fluids')
    expect(extraction.costAmount).toBe(450000)
    expect(extraction.currencyCode).toBe('IDR')
    expect(extraction.serviceDate).toBeNull()
    expect(extraction.odometerKm).toBeNull()
    expect(extraction.suggestedScheduleId).toBe('sched-oil')
    expect(extraction.missingFields).toEqual(['serviceDate', 'odometerKm'])

    // Draft must NOT invent today's date when AI returned null
    const draft = buildRecordDraftFromExtraction(extraction, 'IDR')
    expect(draft.serviceDate).toBe('')
    expect(draft.odometerKm).toBe('')
    expect(draft.syncOdometer).toBe(false)
    expect(draft.maintenanceScheduleId).toBe('sched-oil')
  })

  it('rejects malformed dates, negative values, unknown categories, and invalid schedule IDs', () => {
    const extraction = parseSmartServiceExtraction(
      {
        title: 'Spark plugs',
        category: 'InventedCategory',
        serviceDate: '2026-02-31',
        odometerKm: -500,
        costAmount: -10,
        currencyCode: 'INVALID',
        suggestedScheduleId: 'non-existent-id',
      },
      sampleSchedules,
      'USD',
    )

    expect(extraction.category).toBeNull()
    expect(extraction.serviceDate).toBeNull()
    expect(extraction.odometerKm).toBeNull()
    expect(extraction.costAmount).toBeNull()
    expect(extraction.currencyCode).toBeNull()
    expect(extraction.suggestedScheduleId).toBeNull()
    expect(extraction.missingFields).toEqual(['serviceDate', 'odometerKm', 'costAmount'])
  })

  it('throws when title is missing', () => {
    expect(() => parseSmartServiceExtraction({ title: '   ' })).toThrow()
  })
})

describe('matchScheduleDeterministically', () => {
  it('prefers an explicit valid suggestedScheduleId, otherwise matches active schedules first', () => {
    expect(matchScheduleDeterministically('Brake service', 'sched-brake', sampleSchedules)).toBe(
      'sched-brake',
    )
    expect(matchScheduleDeterministically('Engine Oil Change', null, sampleSchedules)).toBe(
      'sched-oil',
    )
  })
})

describe('parseReceiptExtraction', () => {
  it('parses multi-item receipts and flags subtotal vs total differences', () => {
    const result = parseReceiptExtraction(
      {
        workshopName: 'Bengkel Maju',
        serviceDate: '2026-11-28',
        odometerKm: 85200,
        currencyCode: 'IDR',
        totalCostAmount: 600000,
        items: [
          {
            title: 'Engine oil',
            category: 'Fluids',
            description: '4L 10W-40',
            costAmount: 350000,
          },
          {
            title: 'Oil filter',
            category: 'Filters',
            description: 'OEM filter',
            costAmount: 150000,
          },
        ],
        notes: 'Includes PPN 11% and labor',
        warnings: [],
      },
      sampleSchedules,
      'IDR',
    )

    expect(result.workshopName).toBe('Bengkel Maju')
    expect(result.serviceDate).toBe('2026-11-28')
    expect(result.odometerKm).toBe(85200)
    expect(result.items).toHaveLength(2)
    expect(result.items[0].suggestedScheduleId).toBe('sched-oil')
    expect(result.missingFields).toEqual([])
    expect(result.warnings.some((w) => w.includes('500000') && w.includes('600000'))).toBe(true)
  })

  it('creates one editable fallback item when receipt only lists a total', () => {
    const result = parseReceiptExtraction(
      {
        workshopName: 'Quick Lube',
        serviceDate: null,
        odometerKm: null,
        totalCostAmount: 85,
        currencyCode: 'USD',
        items: [],
      },
      [],
      'USD',
    )

    expect(result.items).toHaveLength(1)
    expect(result.items[0].costAmount).toBe(85)
    expect(result.missingFields).toEqual(['serviceDate', 'odometerKm'])
  })
})
