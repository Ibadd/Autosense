import { z } from 'zod'
import type {
  MaintenanceSchedule,
  MaintenanceTemplate,
  MaintenanceTemplateItem,
} from '@/types/domain'

/**
 * Blank checklist starter from PROJECT_MASTER_PLAN.md Section 8.4.
 * Intentionally contains NO pre-filled km or month intervals — AutoSense
 * never invents manufacturer maintenance intervals.
 */
export const BLANK_STARTER_TEMPLATE_ITEMS: ReadonlyArray<MaintenanceTemplateItem> = [
  {
    itemName: 'Engine Oil',
    category: 'Fluids & Filters',
    intervalKm: null,
    intervalMonths: null,
    dueSoonThresholdKm: null,
    dueSoonThresholdDays: null,
    scheduleSourceNote: null,
  },
  {
    itemName: 'Oil Filter',
    category: 'Fluids & Filters',
    intervalKm: null,
    intervalMonths: null,
    dueSoonThresholdKm: null,
    dueSoonThresholdDays: null,
    scheduleSourceNote: null,
  },
  {
    itemName: 'Engine Air Filter',
    category: 'Fluids & Filters',
    intervalKm: null,
    intervalMonths: null,
    dueSoonThresholdKm: null,
    dueSoonThresholdDays: null,
    scheduleSourceNote: null,
  },
  {
    itemName: 'Transmission Fluid / ATF',
    category: 'Drivetrain',
    intervalKm: null,
    intervalMonths: null,
    dueSoonThresholdKm: null,
    dueSoonThresholdDays: null,
    scheduleSourceNote: null,
  },
  {
    itemName: 'Engine Coolant',
    category: 'Cooling',
    intervalKm: null,
    intervalMonths: null,
    dueSoonThresholdKm: null,
    dueSoonThresholdDays: null,
    scheduleSourceNote: null,
  },
  {
    itemName: 'Brake Fluid',
    category: 'Brakes',
    intervalKm: null,
    intervalMonths: null,
    dueSoonThresholdKm: null,
    dueSoonThresholdDays: null,
    scheduleSourceNote: null,
  },
  {
    itemName: 'Spark Plugs',
    category: 'Ignition',
    intervalKm: null,
    intervalMonths: null,
    dueSoonThresholdKm: null,
    dueSoonThresholdDays: null,
    scheduleSourceNote: null,
  },
  {
    itemName: 'Drive Belts',
    category: 'Engine',
    intervalKm: null,
    intervalMonths: null,
    dueSoonThresholdKm: null,
    dueSoonThresholdDays: null,
    scheduleSourceNote: null,
  },
  {
    itemName: 'Timing Belt / Chain Inspection',
    category: 'Engine',
    intervalKm: null,
    intervalMonths: null,
    dueSoonThresholdKm: null,
    dueSoonThresholdDays: null,
    scheduleSourceNote: null,
  },
  {
    itemName: 'Tires & Rotation',
    category: 'Tires & Wheels',
    intervalKm: null,
    intervalMonths: null,
    dueSoonThresholdKm: null,
    dueSoonThresholdDays: null,
    scheduleSourceNote: null,
  },
  {
    itemName: '12V Battery Check',
    category: 'Electrical',
    intervalKm: null,
    intervalMonths: null,
    dueSoonThresholdKm: null,
    dueSoonThresholdDays: null,
    scheduleSourceNote: null,
  },
]

const positiveIntOrNull = z
  .number()
  .int()
  .positive()
  .max(500_000)
  .nullable()
  .optional()
  .transform((v) => v ?? null)

const nonNegativeIntOrNull = z
  .number()
  .int()
  .min(0)
  .max(100_000)
  .nullable()
  .optional()
  .transform((v) => v ?? null)

export const maintenanceTemplateItemSchema = z.object({
  itemName: z.string().trim().min(1).max(120),
  category: z.string().trim().max(80).nullable().optional().transform((v) => v || null),
  intervalKm: positiveIntOrNull,
  intervalMonths: z
    .number()
    .int()
    .positive()
    .max(240)
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  dueSoonThresholdKm: nonNegativeIntOrNull,
  dueSoonThresholdDays: z
    .number()
    .int()
    .min(0)
    .max(365)
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  scheduleSourceNote: z.string().trim().max(240).nullable().optional().transform((v) => v || null),
})

export const templateExportPayloadSchema = z.object({
  format: z.literal('autosense-maintenance-template-v1'),
  name: z.string().trim().min(1).max(120),
  vehicleMake: z.string().trim().max(80).nullable().optional().transform((v) => v || null),
  vehicleModel: z.string().trim().max(80).nullable().optional().transform((v) => v || null),
  yearRange: z.string().trim().max(40).nullable().optional().transform((v) => v || null),
  engineNotes: z.string().trim().max(120).nullable().optional().transform((v) => v || null),
  sourceReference: z.string().trim().min(1).max(240),
  items: z.array(maintenanceTemplateItemSchema).min(1).max(50),
})

export type TemplateExportPayload = z.infer<typeof templateExportPayloadSchema>

export function buildTemplateItemsFromSchedules(
  schedules: MaintenanceSchedule[],
): MaintenanceTemplateItem[] {
  return schedules.slice(0, 50).map((schedule) => ({
    itemName: schedule.itemName,
    category: schedule.category,
    intervalKm: schedule.intervalKm,
    intervalMonths: schedule.intervalMonths,
    dueSoonThresholdKm: schedule.dueSoonThresholdKm,
    dueSoonThresholdDays: schedule.dueSoonThresholdDays,
    scheduleSourceNote: schedule.scheduleSourceNote,
  }))
}

export function serializeTemplateJson(template: MaintenanceTemplate): string {
  const payload: TemplateExportPayload = {
    format: 'autosense-maintenance-template-v1',
    name: template.name,
    vehicleMake: template.vehicleMake,
    vehicleModel: template.vehicleModel,
    yearRange: template.yearRange,
    engineNotes: template.engineNotes,
    sourceReference: template.sourceReference,
    items: template.items,
  }
  return JSON.stringify(payload, null, 2)
}

export function parseTemplateJson(rawJson: string): TemplateExportPayload {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    throw new Error('Selected file is not valid JSON.')
  }
  const result = templateExportPayloadSchema.safeParse(parsed)
  if (!result.success) {
    throw new Error(
      'JSON file does not match the AutoSense maintenance template schema (name, sourceReference, and at least one item are required).',
    )
  }
  return result.data
}

export function parseTemplateItemsFromJson(raw: unknown): MaintenanceTemplateItem[] {
  if (!Array.isArray(raw)) return []
  const items: MaintenanceTemplateItem[] = []
  for (const entry of raw) {
    const parsed = maintenanceTemplateItemSchema.safeParse(entry)
    if (parsed.success) {
      items.push(parsed.data)
    }
  }
  return items
}
