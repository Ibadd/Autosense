export type MaintenanceStatus =
  | 'up_to_date'
  | 'due_soon'
  | 'due'
  | 'overdue'
  | 'unknown'
  | 'inactive'

export type OdometerSource = 'manual' | 'service_record' | 'import'

export interface UserProfile {
  userId: string
  defaultCurrency: string
  defaultDueSoonKm: number
  defaultDueSoonDays: number
  createdAt: string
  updatedAt: string
}

export interface Vehicle {
  id: string
  ownerId: string
  make: string
  model: string
  modelYear: number | null
  nickname: string | null
  licensePlate: string | null
  variant: string | null
  engine: string | null
  transmission: string | null
  fuelType: string | null
  createdAt: string
  updatedAt: string
}

export interface OdometerReading {
  id: string
  ownerId: string
  vehicleId: string
  maintenanceRecordId: string | null
  readingDate: string
  odometerKm: number
  source: OdometerSource
  notes: string | null
  createdAt: string
}

export interface MaintenanceSchedule {
  id: string
  ownerId: string
  vehicleId: string
  itemName: string
  category: string | null
  intervalKm: number | null
  intervalMonths: number | null
  dueSoonThresholdKm: number | null
  dueSoonThresholdDays: number | null
  baselineLastServiceDate: string | null
  baselineLastServiceOdometerKm: number | null
  scheduleSourceNote: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface MaintenanceRecord {
  id: string
  ownerId: string
  vehicleId: string
  maintenanceScheduleId: string | null
  serviceDate: string
  odometerKm: number | null
  title: string
  category: string | null
  description: string | null
  workshopName: string | null
  costAmount: number | null
  currencyCode: string | null
  isCompleted: boolean
  receiptPath: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}
