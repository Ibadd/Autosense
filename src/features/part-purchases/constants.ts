import type { PartPurchaseCategory } from '@/types/domain'

export const PART_PURCHASE_CATEGORIES: readonly PartPurchaseCategory[] = [
  'spare_part',
  'consumable',
  'accessory',
  'tires_wheels',
  'other',
] as const

export function isPartPurchaseCategory(value: string): value is PartPurchaseCategory {
  return (PART_PURCHASE_CATEGORIES as readonly string[]).includes(value)
}
