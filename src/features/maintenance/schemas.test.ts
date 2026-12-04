import { describe, expect, it } from 'vitest'
import {
  maintenanceRecordSchema,
  maintenanceScheduleSchema,
  validateReceiptFile,
} from '@/features/maintenance/schemas'

describe('maintenanceScheduleSchema', () => {
  it('allows creating a schedule with blank optional intervals and baselines', () => {
    const parsed = maintenanceScheduleSchema.parse({
      itemName: 'Engine oil',
      category: '',
      intervalKm: '',
      intervalMonths: '',
      dueSoonThresholdKm: '',
      dueSoonThresholdDays: '',
      baselineLastServiceDate: '',
      baselineLastServiceOdometerKm: '',
      scheduleSourceNote: '',
      isActive: true,
    })

    expect(parsed.itemName).toBe('Engine oil')
    expect(parsed.intervalKm).toBeNull()
    expect(parsed.intervalMonths).toBeNull()
    expect(parsed.baselineLastServiceDate).toBeNull()
    expect(parsed.isActive).toBe(true)
  })

  it('rejects non-positive intervals', () => {
    expect(() =>
      maintenanceScheduleSchema.parse({ itemName: 'Oil', intervalKm: '0' }),
    ).toThrow()
    expect(() =>
      maintenanceScheduleSchema.parse({ itemName: 'Oil', intervalMonths: '-2' }),
    ).toThrow()
  })
})

describe('maintenanceRecordSchema', () => {
  it('parses decimal costs and uppercases currency code', () => {
    const parsed = maintenanceRecordSchema.parse({
      maintenanceScheduleId: '',
      serviceDate: '2026-09-10',
      odometerKm: '88500',
      title: 'Brake fluid flush',
      category: 'Brakes',
      costAmount: '125.50',
      currencyCode: 'usd',
      isCompleted: true,
      syncOdometer: true,
    })

    expect(parsed.costAmount).toBe(125.5)
    expect(parsed.currencyCode).toBe('USD')
    expect(parsed.maintenanceScheduleId).toBeNull()
  })

  it('rejects negative cost amounts', () => {
    expect(() =>
      maintenanceRecordSchema.parse({
        serviceDate: '2026-09-10',
        title: 'Oil change',
        costAmount: '-10',
      }),
    ).toThrow()
  })
})

describe('validateReceiptFile', () => {
  it('accepts valid PDF and JPEG receipts under 10 MB', () => {
    const pdf = new File(['hello'], 'invoice.pdf', { type: 'application/pdf' })
    const jpg = new File(['img'], 'receipt.jpg', { type: 'image/jpeg' })
    expect(validateReceiptFile(pdf)).toBeNull()
    expect(validateReceiptFile(jpg)).toBeNull()
  })

  it('rejects unsupported file types and oversized files', () => {
    const exe = new File(['bad'], 'script.exe', { type: 'application/octet-stream' })
    expect(validateReceiptFile(exe)).not.toBeNull()

    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'huge.png', {
      type: 'image/png',
    })
    expect(validateReceiptFile(big)).not.toBeNull()
  })
})
