import { z } from 'zod'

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

export const vehicleFormSchema = z.object({
  make: z.string().trim().min(1, 'Make is required').max(80, 'Make is too long'),
  model: z.string().trim().min(1, 'Model is required').max(80, 'Model is too long'),
  modelYear: optionalInteger(1900, 2100, 'Model year'),
  nickname: optionalTrimmedString(80),
  licensePlate: optionalTrimmedString(32),
  variant: optionalTrimmedString(80),
  engine: optionalTrimmedString(80),
  transmission: optionalTrimmedString(60),
  fuelType: optionalTrimmedString(40),
  initialOdometerKm: optionalInteger(0, 5_000_000, 'Odometer reading'),
})

export type VehicleFormInput = z.input<typeof vehicleFormSchema>
export type VehicleFormValues = z.output<typeof vehicleFormSchema>
