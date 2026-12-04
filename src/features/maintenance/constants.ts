/**
 * Suggested maintenance item names from the project specification (Section 8.4).
 * These are name/category suggestions only — AutoSense never assumes or invents
 * manufacturer service intervals.
 */
export const SUGGESTED_MAINTENANCE_ITEMS: ReadonlyArray<{
  itemName: string
  category: string
}> = [
  { itemName: 'Engine oil', category: 'Fluids' },
  { itemName: 'Oil filter', category: 'Filters' },
  { itemName: 'Air filter', category: 'Filters' },
  { itemName: 'Transmission fluid / ATF', category: 'Fluids' },
  { itemName: 'Coolant', category: 'Fluids' },
  { itemName: 'Brake fluid', category: 'Brakes' },
  { itemName: 'Spark plugs', category: 'Ignition' },
  { itemName: 'Drive belts', category: 'Belts & Chains' },
  { itemName: 'Timing belt / timing chain', category: 'Belts & Chains' },
  { itemName: 'Tires', category: 'Tires & Wheels' },
  { itemName: 'Battery', category: 'Battery & Electrical' },
]

export const MAINTENANCE_CATEGORIES = [
  'Fluids',
  'Filters',
  'Brakes',
  'Ignition',
  'Belts & Chains',
  'Tires & Wheels',
  'Battery & Electrical',
  'Suspension & Steering',
  'Inspection',
  'Other',
] as const

export const ALLOWED_RECEIPT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const

export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024 // 10 MB
