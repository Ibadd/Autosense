import { z } from 'zod'
import { PART_PURCHASE_CATEGORIES } from '@/features/part-purchases/constants'

function optionalTrimmedString(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional()
}

function requiredPositiveNumber(max: number, label: string) {
  return z
    .union([z.string(), z.number()])
    .transform((val) => {
      if (typeof val === 'string') {
        const trimmed = val.trim()
        if (trimmed.length === 0) return Number.NaN
        return Number(trimmed)
      }
      return val
    })
    .refine((val) => Number.isFinite(val) && val > 0 && val <= max, {
      message: `${label} must be greater than 0`,
    })
}

function requiredNonNegativeNumber(max: number, label: string) {
  return z
    .union([z.string(), z.number()])
    .transform((val) => {
      if (typeof val === 'string') {
        const trimmed = val.trim()
        if (trimmed.length === 0) return Number.NaN
        return Number(trimmed)
      }
      return val
    })
    .refine((val) => Number.isFinite(val) && val >= 0 && val <= max, {
      message: `${label} must be a non-negative number`,
    })
}

export const partPurchaseSchema = z.object({
  itemName: z.string().trim().min(1, 'Item name is required').max(160),
  category: z.enum(PART_PURCHASE_CATEGORIES as [
    'spare_part',
    'consumable',
    'accessory',
    'tires_wheels',
    'other',
  ]),
  purchaseDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Purchase date is required (YYYY-MM-DD)'),
  quantity: requiredPositiveNumber(10_000, 'Quantity'),
  unitPrice: requiredNonNegativeNumber(1_000_000_000_000, 'Unit price'),
  totalCost: requiredNonNegativeNumber(1_000_000_000_000, 'Total cost'),
  currencyCode: z
    .string()
    .trim()
    .transform((val) => val.toUpperCase())
    .refine((val) => val.length >= 3 && val.length <= 10, {
      message: 'Use a 3-letter currency code (e.g. USD, IDR)',
    }),
  vendorOrStore: optionalTrimmedString(140),
  brandOrPartNumber: optionalTrimmedString(140),
  notes: optionalTrimmedString(1000),
  linkedServiceRecordId: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null
      const trimmed = val.trim()
      return trimmed.length === 0 ? null : trimmed
    }),
})

export type PartPurchaseFormInput = z.input<typeof partPurchaseSchema>
export type PartPurchaseFormValues = z.output<typeof partPurchaseSchema>
