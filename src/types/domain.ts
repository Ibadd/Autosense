export type MaintenanceStatus =
  | 'up_to_date'
  | 'due_soon'
  | 'due'
  | 'overdue'
  | 'unknown'
  | 'inactive'

export type OdometerSource = 'manual' | 'service_record' | 'import'

export type OfflineMutationStatus = 'pending' | 'syncing' | 'failed'

export type PlanTier = 'free' | 'pro'

export type AiFeatureName =
  | 'smart_service_entry'
  | 'extract_receipt'
  | 'maintenance_insights'
  | 'vehicle_diagnostics'

export interface UserProfile {
  userId: string
  defaultCurrency: string
  defaultDueSoonKm: number
  defaultDueSoonDays: number
  remindersEnabled: boolean
  browserNotificationsEnabled: boolean
  planTier: PlanTier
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
  pendingSyncStatus?: OfflineMutationStatus
  offlineMutationId?: string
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
  pendingSyncStatus?: OfflineMutationStatus
  offlineMutationId?: string
}

export type ObdSensorKey =
  | 'rpm'
  | 'coolantTempC'
  | 'speedKmh'
  | 'intakeTempC'
  | 'mafGs'
  | 'stftPercent'
  | 'ltftPercent'

export interface ObdSamplePoint {
  index: number
  timestampLabel: string
  rpm: number | null
  coolantTempC: number | null
  speedKmh: number | null
  intakeTempC: number | null
  mafGs: number | null
  stftPercent: number | null
  ltftPercent: number | null
}

export interface ObdMetricStats {
  min: number
  avg: number
  max: number
  count: number
}

export type ObdSummaryMetrics = Partial<Record<ObdSensorKey, ObdMetricStats>>

export interface ObdImportSession {
  id: string
  ownerId: string
  vehicleId: string
  fileName: string
  sourceApp: string | null
  recordedAt: string
  rowCount: number
  dtcCodes: string[]
  summaryMetrics: ObdSummaryMetrics
  samples: ObdSamplePoint[]
  notes: string | null
  createdAt: string
}

export interface MaintenanceTemplateItem {
  itemName: string
  category: string | null
  intervalKm: number | null
  intervalMonths: number | null
  dueSoonThresholdKm: number | null
  dueSoonThresholdDays: number | null
  scheduleSourceNote: string | null
}

export interface MaintenanceTemplate {
  id: string
  ownerId: string
  name: string
  vehicleMake: string | null
  vehicleModel: string | null
  yearRange: string | null
  engineNotes: string | null
  sourceReference: string
  items: MaintenanceTemplateItem[]
  createdAt: string
  updatedAt: string
}

export type SafetyTriageLevel = 'stop_driving_now' | 'inspect_soon' | 'monitor_and_plan'

export interface DeterministicSafetyFlag {
  code: string
  severity: 'critical' | 'warning'
  title: string
  detail: string
}

export interface DiagnosticHypothesis {
  title: string
  likelihood: 'low' | 'moderate'
  rationale: string
  supportingEvidence: string[]
  uncertaintyNote: string
}

export interface DiagnosticPhysicalCheck {
  step: string
  performer: 'owner_visual_only' | 'qualified_mechanic'
  why: string
}

export interface AiDiagnosticResult {
  safetyTriage: SafetyTriageLevel
  safetyReason: string
  summary: string
  observedEvidence: string[]
  possibleCauses: DiagnosticHypothesis[]
  missingInformation: string[]
  recommendedPhysicalChecks: DiagnosticPhysicalCheck[]
  disclaimer: string
}

export interface DiagnosticSession {
  id: string
  ownerId: string
  vehicleId: string
  linkedObdSessionId: string | null
  symptoms: string
  symptomTags: string[]
  drivingContext: string | null
  safetyTriage: SafetyTriageLevel
  dtcCodes: string[]
  deterministicFlags: DeterministicSafetyFlag[]
  aiResult: AiDiagnosticResult
  modelUsed: string | null
  createdAt: string
}

export interface AiUsageLog {
  id: string
  ownerId: string
  feature: AiFeatureName
  modelUsed: string | null
  createdAt: string
}

export type PartPurchaseCategory =
  | 'spare_part'
  | 'consumable'
  | 'accessory'
  | 'tires_wheels'
  | 'other'

export interface PartPurchase {
  id: string
  userId: string
  vehicleId: string
  itemName: string
  category: PartPurchaseCategory
  purchaseDate: string
  quantity: number
  unitPrice: number
  totalCost: number
  currencyCode: string
  vendorOrStore: string | null
  brandOrPartNumber: string | null
  notes: string | null
  receiptUrl: string | null
  linkedServiceRecordId: string | null
  createdAt: string
  updatedAt: string
  pendingSyncStatus?: OfflineMutationStatus
  offlineMutationId?: string
}
