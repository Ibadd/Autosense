import { z } from 'zod'
import {
  ALLOWED_RECEIPT_MIME_TYPES,
  MAX_RECEIPT_BYTES,
} from '@/features/maintenance/constants'

function optionalTrimmedString(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional()
}

function optionalInteger(min: number, max: number, label: string) {
  return z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null
      if (typeof val === 'string') {
        const trimmed = val.trim()
        if (trimmed.length === 0) return null
        return Number(trimmed)
      }
      return val
    })
    .refine((val) => val === null || (Number.isInteger(val) && val >= min && val <= max), {
      message: `${label} must be a whole number between ${min} and ${max}`,
    })
}

function optionalNonNegativeNumber(max: number, label: string) {
  return z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null
      if (typeof val === 'string') {
        const trimmed = val.trim()
        if (trimmed.length === 0) return null
        return Number(trimmed)
      }
      return val
    })
    .refine((val) => val === null || (Number.isFinite(val) && val >= 0 && val <= max), {
      message: `${label} must be a non-negative number`,
    })
}

function optionalIsoDate(label: string) {
  return z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null
      const trimmed = val.trim()
      return trimmed.length === 0 ? null : trimmed
    })
    .refine((val) => val === null || /^\d{4}-\d{2}-\d{2}$/.test(val), {
      message: `${label} must be a valid date (YYYY-MM-DD)`,
    })
}

export const maintenanceScheduleSchema = z.object({
  itemName: z.string().trim().min(1, 'Maintenance item name is required').max(120),
  category: optionalTrimmedString(80),
  intervalKm: optionalInteger(1, 1_000_000, 'Mileage interval'),
  intervalMonths: optionalInteger(1, 240, 'Time interval (months)'),
  dueSoonThresholdKm: optionalInteger(0, 100_000, 'Due-soon mileage threshold'),
  dueSoonThresholdDays: optionalInteger(0, 365, 'Due-soon days threshold'),
  baselineLastServiceDate: optionalIsoDate('Last service date'),
  baselineLastServiceOdometerKm: optionalInteger(0, 5_000_000, 'Last service odometer'),
  scheduleSourceNote: optionalTrimmedString(300),
  isActive: z.boolean().default(true),
})

export type MaintenanceScheduleFormInput = z.input<typeof maintenanceScheduleSchema>
export type MaintenanceScheduleFormValues = z.output<typeof maintenanceScheduleSchema>

export const maintenanceRecordSchema = z.object({
  maintenanceScheduleId: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null
      const trimmed = val.trim()
      return trimmed.length === 0 ? null : trimmed
    }),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Service date is required (YYYY-MM-DD)'),
  odometerKm: optionalInteger(0, 5_000_000, 'Service odometer'),
  title: z.string().trim().min(1, 'Title is required').max(140),
  category: optionalTrimmedString(80),
  description: optionalTrimmedString(1000),
  workshopName: optionalTrimmedString(120),
  costAmount: optionalNonNegativeNumber(1_000_000_000_000, 'Cost amount'),
  currencyCode: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null
      const trimmed = val.trim().toUpperCase()
      return trimmed.length === 0 ? null : trimmed
    })
    .refine((val) => val === null || (val.length >= 3 && val.length <= 10), {
      message: 'Use a 3-letter currency code (e.g. USD, IDR)',
    }),
  isCompleted: z.boolean().default(true),
  notes: optionalTrimmedString(1000),
  syncOdometer: z.boolean().default(true),
})

export type MaintenanceRecordFormInput = z.input<typeof maintenanceRecordSchema>
export type MaintenanceRecordFormValues = z.output<typeof maintenanceRecordSchema>

export function validateReceiptFile(file: File): string | null {
  if (!ALLOWED_RECEIPT_MIME_TYPES.includes(file.type as (typeof ALLOWED_RECEIPT_MIME_TYPES)[number])) {
    return 'Receipt must be a JPEG, PNG, WebP image, or PDF file.'
  }
  if (file.size > MAX_RECEIPT_BYTES) {
    return 'Receipt file must be 10 MB or smaller.'
  }
  return null
}
