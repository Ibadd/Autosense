import { describe, expect, it } from 'vitest'
import {
  getLatestOdometerReading,
  odometerFormSchema,
  validateOdometerChronology,
} from '@/features/odometer/validation'
import type { OdometerReading } from '@/types/domain'

function makeReading(overrides: Partial<OdometerReading>): OdometerReading {
  return {
    id: overrides.id ?? 'reading-1',
    ownerId: 'user-1',
    vehicleId: 'veh-1',
    maintenanceRecordId: null,
    readingDate: overrides.readingDate ?? '2026-06-01',
    odometerKm: overrides.odometerKm ?? 50000,
    source: overrides.source ?? 'manual',
    notes: overrides.notes ?? null,
    createdAt: overrides.createdAt ?? '2026-06-01T10:00:00Z',
  }
}

describe('getLatestOdometerReading', () => {
  it('returns null when no readings exist', () => {
    expect(getLatestOdometerReading([])).toBeNull()
  })

  it('picks the most recent date and highest odometer on ties', () => {
    const readings = [
      makeReading({ id: 'r1', readingDate: '2026-05-01', odometerKm: 48000 }),
      makeReading({ id: 'r2', readingDate: '2026-06-10', odometerKm: 50200 }),
      makeReading({ id: 'r3', readingDate: '2026-06-10', odometerKm: 50500 }),
    ]
    expect(getLatestOdometerReading(readings)?.id).toBe('r3')
  })
})

describe('validateOdometerChronology', () => {
  const history: OdometerReading[] = [
    makeReading({ id: 'r1', readingDate: '2026-01-10', odometerKm: 40000 }),
    makeReading({ id: 'r2', readingDate: '2026-06-15', odometerKm: 45000 }),
  ]

  it('accepts an increasing reading on a newer date', () => {
    const result = validateOdometerChronology(
      { readingDate: '2026-07-01', odometerKm: 46200 },
      history,
    )
    expect(result.valid).toBe(true)
  })

  it('accepts an equal reading on the same or newer date', () => {
    const result = validateOdometerChronology(
      { readingDate: '2026-06-15', odometerKm: 45000 },
      history,
    )
    expect(result.valid).toBe(true)
  })

  it('rejects a new reading lower than an earlier recorded mileage', () => {
    const result = validateOdometerChronology(
      { readingDate: '2026-07-01', odometerKm: 44900 },
      history,
    )
    expect(result.valid).toBe(false)
    expect(result.conflictingReading?.id).toBe('r2')
  })

  it('accepts a valid backdated reading between two historical readings', () => {
    const result = validateOdometerChronology(
      { readingDate: '2026-03-15', odometerKm: 42500 },
      history,
    )
    expect(result.valid).toBe(true)
  })

  it('rejects a backdated reading that exceeds a later recorded mileage', () => {
    const result = validateOdometerChronology(
      { readingDate: '2026-03-15', odometerKm: 46000 },
      history,
    )
    expect(result.valid).toBe(false)
    expect(result.conflictingReading?.id).toBe('r2')
  })

  it('allows correcting a typo on an existing latest reading when excludeReadingId is passed', () => {
    const typoHistory = [
      makeReading({ id: 'r1', readingDate: '2026-01-10', odometerKm: 40000 }),
      makeReading({ id: 'r2', readingDate: '2026-06-15', odometerKm: 450000 }),
    ]

    const result = validateOdometerChronology(
      { readingDate: '2026-06-15', odometerKm: 45000 },
      typoHistory,
      'r2',
    )
    expect(result.valid).toBe(true)
  })
})

describe('odometerFormSchema', () => {
  it('parses valid form strings into clean numbers and nullable notes', () => {
    const parsed = odometerFormSchema.parse({
      readingDate: '2026-08-01',
      odometerKm: '91250',
      notes: '   ',
    })
    expect(parsed).toEqual({
      readingDate: '2026-08-01',
      odometerKm: 91250,
      notes: null,
    })
  })

  it('rejects negative or decimal odometer values', () => {
    expect(() =>
      odometerFormSchema.parse({ readingDate: '2026-08-01', odometerKm: '-5' }),
    ).toThrow()
    expect(() =>
      odometerFormSchema.parse({ readingDate: '2026-08-01', odometerKm: '123.5' }),
    ).toThrow()
  })
})
