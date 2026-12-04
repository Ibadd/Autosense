import { z } from 'zod'
import { formatDate, formatOdometer } from '@/lib/format'
import type { OdometerReading } from '@/types/domain'

export const odometerFormSchema = z.object({
  readingDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date (YYYY-MM-DD)'),
  odometerKm: z
    .union([z.string(), z.number()])
    .transform((val) => {
      if (typeof val === 'string') {
        const trimmed = val.trim()
        if (trimmed.length === 0) return Number.NaN
        return Number(trimmed)
      }
      return val
    })
    .refine((val) => Number.isInteger(val) && val >= 0 && val <= 5_000_000, {
      message: 'Odometer must be a whole number of kilometers (0 or greater)',
    }),
  notes: z
    .string()
    .trim()
    .max(300, 'Notes must be 300 characters or fewer')
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional(),
})

export type OdometerFormInput = z.input<typeof odometerFormSchema>
export type OdometerFormValues = z.output<typeof odometerFormSchema>

export function sortOdometerReadingsDescending(readings: OdometerReading[]): OdometerReading[] {
  return [...readings].sort((a, b) => {
    if (a.readingDate !== b.readingDate) {
      return a.readingDate < b.readingDate ? 1 : -1
    }
    if (a.odometerKm !== b.odometerKm) {
      return b.odometerKm - a.odometerKm
    }
    if (a.createdAt !== b.createdAt) {
      return a.createdAt < b.createdAt ? 1 : -1
    }
    return 0
  })
}

export function getLatestOdometerReading(readings: OdometerReading[]): OdometerReading | null {
  if (readings.length === 0) return null
  return sortOdometerReadingsDescending(readings)[0] ?? null
}

export interface ChronologyCheckResult {
  valid: boolean
  reason?: string
  conflictingReading?: OdometerReading
}

/**
 * Validates that a candidate odometer reading is monotonically non-decreasing
 * relative to existing readings ordered by readingDate.
 * Pass excludeReadingId when editing an existing reading so a typo can be corrected.
 */
export function validateOdometerChronology(
  candidate: { readingDate: string; odometerKm: number },
  existingReadings: OdometerReading[],
  excludeReadingId?: string,
): ChronologyCheckResult {
  const others = excludeReadingId
    ? existingReadings.filter((reading) => reading.id !== excludeReadingId)
    : existingReadings

  let highestOnOrBefore: OdometerReading | null = null
  let lowestAfter: OdometerReading | null = null

  for (const reading of others) {
    if (reading.readingDate <= candidate.readingDate) {
      if (
        !highestOnOrBefore ||
        reading.odometerKm > highestOnOrBefore.odometerKm ||
        (reading.odometerKm === highestOnOrBefore.odometerKm &&
          reading.readingDate > highestOnOrBefore.readingDate)
      ) {
        highestOnOrBefore = reading
      }
    } else {
      if (
        !lowestAfter ||
        reading.odometerKm < lowestAfter.odometerKm ||
        (reading.odometerKm === lowestAfter.odometerKm &&
          reading.readingDate < lowestAfter.readingDate)
      ) {
        lowestAfter = reading
      }
    }
  }

  if (highestOnOrBefore && candidate.odometerKm < highestOnOrBefore.odometerKm) {
    return {
      valid: false,
      conflictingReading: highestOnOrBefore,
      reason: `Odometer cannot be lower than the ${formatOdometer(highestOnOrBefore.odometerKm)} reading recorded on ${formatDate(highestOnOrBefore.readingDate)}. If that earlier reading was a typo, edit it directly in the odometer history.`,
    }
  }

  if (lowestAfter && candidate.odometerKm > lowestAfter.odometerKm) {
    return {
      valid: false,
      conflictingReading: lowestAfter,
      reason: `Odometer cannot exceed the later ${formatOdometer(lowestAfter.odometerKm)} reading recorded on ${formatDate(lowestAfter.readingDate)}.`,
    }
  }

  return { valid: true }
}
