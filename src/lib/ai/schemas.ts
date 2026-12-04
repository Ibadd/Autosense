import { isValid, parseISO } from 'date-fns'
import { z } from 'zod'
import { MAINTENANCE_CATEGORIES } from '@/features/maintenance/constants'
import type { MaintenanceRecordFormInput } from '@/features/maintenance/schemas'
import type { MaintenanceSchedule } from '@/types/domain'

export type MissingAiField =
  | 'serviceDate'
  | 'odometerKm'
  | 'costAmount'
  | 'workshopName'

const ALLOWED_CATEGORY_MAP = new Map<string, string>(
  MAINTENANCE_CATEGORIES.map((category) => [category.toLowerCase(), category]),
)

function sanitizeString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed.length === 0) return null
  return trimmed.slice(0, maxLength)
}

function sanitizeIsoDate(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null
  const parsed = parseISO(trimmed)
  if (!isValid(parsed)) return null
  // Confirm calendar rollover did not occur (e.g. 2026-02-31)
  const [y, m, d] = trimmed.split('-').map(Number)
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() + 1 !== m ||
    parsed.getDate() !== d
  ) {
    return null
  }
  return trimmed
}

function sanitizeOdometerKm(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const num = typeof value === 'number' ? value : Number(String(value).replace(/[,_\s]/g, ''))
  if (!Number.isFinite(num) || num < 0 || num > 5_000_000) return null
  return Math.round(num)
}

function sanitizeCostAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const num = typeof value === 'number' ? value : Number(String(value).replace(/[,_\s]/g, ''))
  if (!Number.isFinite(num) || num < 0 || num > 1_000_000_000_000) return null
  return Math.round(num * 100) / 100
}

function sanitizeCurrencyCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(trimmed)) return null
  return trimmed
}

function sanitizeCategory(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const key = value.trim().toLowerCase()
  return ALLOWED_CATEGORY_MAP.get(key) ?? null
}

function sanitizeWarnings(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().slice(0, 240))
    .slice(0, 10)
}

export function matchScheduleDeterministically(
  title: string,
  suggestedId: string | null,
  schedules: ReadonlyArray<Pick<MaintenanceSchedule, 'id' | 'itemName' | 'isActive'>>,
): string | null {
  if (schedules.length === 0) return null

  if (suggestedId && schedules.some((s) => s.id === suggestedId)) {
    return suggestedId
  }

  const normalizedTitle = title.trim().toLowerCase()
  if (!normalizedTitle) return null

  const activeFirst = [...schedules].sort((a, b) => Number(b.isActive) - Number(a.isActive))
  for (const schedule of activeFirst) {
    const item = schedule.itemName.trim().toLowerCase()
    if (!item) continue
    if (normalizedTitle.includes(item) || item.includes(normalizedTitle)) {
      return schedule.id
    }
  }

  return null
}

const rawSmartServiceSchema = z.object({
  title: z.unknown(),
  category: z.unknown().optional(),
  description: z.unknown().optional(),
  workshopName: z.unknown().optional(),
  serviceDate: z.unknown().optional(),
  odometerKm: z.unknown().optional(),
  costAmount: z.unknown().optional(),
  currencyCode: z.unknown().optional(),
  notes: z.unknown().optional(),
  suggestedScheduleId: z.unknown().optional(),
  warnings: z.unknown().optional(),
})

export interface SmartServiceExtraction {
  title: string
  category: string | null
  description: string | null
  workshopName: string | null
  serviceDate: string | null
  odometerKm: number | null
  costAmount: number | null
  currencyCode: string | null
  notes: string | null
  suggestedScheduleId: string | null
  missingFields: MissingAiField[]
  warnings: string[]
}

export function parseSmartServiceExtraction(
  raw: unknown,
  schedules: ReadonlyArray<Pick<MaintenanceSchedule, 'id' | 'itemName' | 'isActive'>> = [],
  defaultCurrency = 'USD',
): SmartServiceExtraction {
  const parsed = rawSmartServiceSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error('AI returned an invalid Smart Service Entry payload.')
  }

  const data = parsed.data
  const title = sanitizeString(data.title, 140)
  if (!title) {
    throw new Error('AI could not identify a maintenance item from your note.')
  }

  const serviceDate = sanitizeIsoDate(data.serviceDate)
  const odometerKm = sanitizeOdometerKm(data.odometerKm)
  const costAmount = sanitizeCostAmount(data.costAmount)
  const currencyCode =
    sanitizeCurrencyCode(data.currencyCode) ??
    (costAmount !== null ? sanitizeCurrencyCode(defaultCurrency) : null)
  const workshopName = sanitizeString(data.workshopName, 120)
  const category = sanitizeCategory(data.category)
  const description = sanitizeString(data.description, 1000)
  const notes = sanitizeString(data.notes, 1000)
  const suggestedScheduleId = matchScheduleDeterministically(
    title,
    sanitizeString(data.suggestedScheduleId, 64),
    schedules,
  )

  const missingFields: MissingAiField[] = []
  if (serviceDate === null) missingFields.push('serviceDate')
  if (odometerKm === null) missingFields.push('odometerKm')
  if (costAmount === null) missingFields.push('costAmount')

  return {
    title,
    category,
    description,
    workshopName,
    serviceDate,
    odometerKm,
    costAmount,
    currencyCode,
    notes,
    suggestedScheduleId,
    missingFields,
    warnings: sanitizeWarnings(data.warnings),
  }
}

/**
 * Converts a validated AI extraction into editable form defaults.
 * Notice serviceDate stays empty ('') when AI returned null so missing dates are
 * never silently fabricated before user review.
 */
export function buildRecordDraftFromExtraction(
  extraction: SmartServiceExtraction,
  defaultCurrency = 'USD',
): MaintenanceRecordFormInput {
  return {
    maintenanceScheduleId: extraction.suggestedScheduleId ?? '',
    serviceDate: extraction.serviceDate ?? '',
    odometerKm: extraction.odometerKm !== null ? String(extraction.odometerKm) : '',
    title: extraction.title,
    category: extraction.category ?? '',
    description: extraction.description ?? '',
    workshopName: extraction.workshopName ?? '',
    costAmount: extraction.costAmount !== null ? String(extraction.costAmount) : '',
    currencyCode: extraction.currencyCode ?? defaultCurrency,
    isCompleted: true,
    notes: extraction.notes ?? '',
    syncOdometer: extraction.odometerKm !== null,
  }
}

const rawReceiptItemSchema = z.object({
  title: z.unknown(),
  category: z.unknown().optional(),
  description: z.unknown().optional(),
  costAmount: z.unknown().optional(),
  suggestedScheduleId: z.unknown().optional(),
})

const rawReceiptSchema = z.object({
  workshopName: z.unknown().optional(),
  serviceDate: z.unknown().optional(),
  odometerKm: z.unknown().optional(),
  currencyCode: z.unknown().optional(),
  totalCostAmount: z.unknown().optional(),
  items: z.array(rawReceiptItemSchema).optional(),
  notes: z.unknown().optional(),
  warnings: z.unknown().optional(),
})

export interface ExtractedReceiptItem {
  id: string
  title: string
  category: string | null
  description: string | null
  costAmount: number | null
  suggestedScheduleId: string | null
}

export interface ReceiptExtraction {
  workshopName: string | null
  serviceDate: string | null
  odometerKm: number | null
  currencyCode: string | null
  totalCostAmount: number | null
  items: ExtractedReceiptItem[]
  notes: string | null
  missingFields: MissingAiField[]
  warnings: string[]
}

export function parseReceiptExtraction(
  raw: unknown,
  schedules: ReadonlyArray<Pick<MaintenanceSchedule, 'id' | 'itemName' | 'isActive'>> = [],
  defaultCurrency = 'USD',
): ReceiptExtraction {
  const parsed = rawReceiptSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error('AI returned an invalid receipt extraction payload.')
  }

  const data = parsed.data
  const workshopName = sanitizeString(data.workshopName, 120)
  const serviceDate = sanitizeIsoDate(data.serviceDate)
  const odometerKm = sanitizeOdometerKm(data.odometerKm)
  const totalCostAmount = sanitizeCostAmount(data.totalCostAmount)
  const notes = sanitizeString(data.notes, 1000)

  const items: ExtractedReceiptItem[] = (data.items ?? [])
    .map((item, idx): ExtractedReceiptItem | null => {
      const title = sanitizeString(item.title, 140)
      if (!title) return null
      return {
        id: `receipt-item-${idx + 1}`,
        title,
        category: sanitizeCategory(item.category),
        description: sanitizeString(item.description, 1000),
        costAmount: sanitizeCostAmount(item.costAmount),
        suggestedScheduleId: matchScheduleDeterministically(
          title,
          sanitizeString(item.suggestedScheduleId, 64),
          schedules,
        ),
      }
    })
    .filter((item): item is ExtractedReceiptItem => item !== null)

  // If the receipt has a readable total/workshop but no itemized rows, give one editable draft row
  if (items.length === 0 && (totalCostAmount !== null || workshopName !== null)) {
    items.push({
      id: 'receipt-item-1',
      title: workshopName ? `Maintenance at ${workshopName}` : 'Workshop Maintenance Service',
      category: null,
      description: null,
      costAmount: totalCostAmount,
      suggestedScheduleId: null,
    })
  }

  const hasAnyCost =
    totalCostAmount !== null || items.some((item) => item.costAmount !== null)
  const currencyCode =
    sanitizeCurrencyCode(data.currencyCode) ??
    (hasAnyCost ? sanitizeCurrencyCode(defaultCurrency) : null)

  const missingFields: MissingAiField[] = []
  if (serviceDate === null) missingFields.push('serviceDate')
  if (odometerKm === null) missingFields.push('odometerKm')
  if (!hasAnyCost) missingFields.push('costAmount')
  if (workshopName === null) missingFields.push('workshopName')

  const warnings = sanitizeWarnings(data.warnings)

  if (totalCostAmount !== null && items.length > 0 && items.every((i) => i.costAmount !== null)) {
    const itemizedSum = Math.round(
      items.reduce((acc, item) => acc + (item.costAmount ?? 0), 0) * 100,
    ) / 100
    if (Math.abs(itemizedSum - totalCostAmount) > 0.01) {
      warnings.push(
        `Itemized subtotal (${itemizedSum}) differs from receipt total (${totalCostAmount}). Check tax, labor, or discounts before saving.`,
      )
    }
  }

  return {
    workshopName,
    serviceDate,
    odometerKm,
    currencyCode,
    totalCostAmount,
    items,
    notes,
    missingFields,
    warnings,
  }
}
