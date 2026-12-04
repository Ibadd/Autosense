import { addMonths, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns'
import type {
  MaintenanceRecord,
  MaintenanceSchedule,
  MaintenanceStatus,
} from '@/types/domain'

export const DEFAULT_DUE_SOON_KM = 500
export const DEFAULT_DUE_SOON_DAYS = 14

export type DimensionStatus = 'up_to_date' | 'due_soon' | 'due' | 'overdue' | 'missing_data' | 'not_configured'

export interface MileageEvaluation {
  status: DimensionStatus
  intervalKm: number | null
  thresholdKm: number
  lastServiceOdometerKm: number | null
  nextDueOdometerKm: number | null
  remainingKm: number | null
  missingReason: string | null
}

export interface TimeEvaluation {
  status: DimensionStatus
  intervalMonths: number | null
  thresholdDays: number
  lastServiceDate: string | null
  nextDueDate: string | null
  remainingDays: number | null
  missingReason: string | null
}

export interface EvaluatedSchedule {
  schedule: MaintenanceSchedule
  status: MaintenanceStatus
  effectiveLastServiceDate: string | null
  effectiveLastServiceOdometerKm: number | null
  baselineSource: 'service_record' | 'manual_baseline' | 'mixed' | 'none'
  mileage: MileageEvaluation
  time: TimeEvaluation
  missingDataReasons: string[]
}

export interface MaintenanceSummaryCounts {
  total: number
  overdue: number
  due: number
  dueSoon: number
  upToDate: number
  unknown: number
  inactive: number
}

export interface EvaluateOptions {
  today?: string
  defaultDueSoonKm?: number
  defaultDueSoonDays?: number
}

const STATUS_SEVERITY: Record<Exclude<DimensionStatus, 'missing_data' | 'not_configured'>, number> = {
  up_to_date: 0,
  due_soon: 1,
  due: 2,
  overdue: 3,
}

const SORT_PRIORITY: Record<MaintenanceStatus, number> = {
  overdue: 0,
  due: 1,
  due_soon: 2,
  unknown: 3,
  up_to_date: 4,
  inactive: 5,
}

function parseStrictIsoDate(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null
  }
  const parsed = parseISO(value)
  if (!isValid(parsed)) {
    return null
  }
  // Ensure calendar rollover like 2026-02-31 is rejected
  if (format(parsed, 'yyyy-MM-dd') !== value) {
    return null
  }
  return parsed
}

function isValidNonNegativeNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isValidPositiveNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function resolveEffectiveBaseline(
  schedule: MaintenanceSchedule,
  records: MaintenanceRecord[],
): {
  lastServiceDate: string | null
  lastServiceOdometerKm: number | null
  source: 'service_record' | 'manual_baseline' | 'mixed' | 'none'
} {
  const completedLinked = records
    .filter(
      (record) =>
        record.isCompleted &&
        record.maintenanceScheduleId === schedule.id &&
        record.vehicleId === schedule.vehicleId,
    )
    .sort((a, b) => {
      if (a.serviceDate !== b.serviceDate) {
        return a.serviceDate < b.serviceDate ? 1 : -1
      }
      const odoA = a.odometerKm ?? -1
      const odoB = b.odometerKm ?? -1
      if (odoA !== odoB) {
        return odoB - odoA
      }
      if (a.createdAt !== b.createdAt) {
        return a.createdAt < b.createdAt ? 1 : -1
      }
      return 0
    })

  const latestRecord = completedLinked[0] ?? null
  const latestRecordWithOdo =
    completedLinked.find((record) => isValidNonNegativeNumber(record.odometerKm)) ?? null

  const manualDate = parseStrictIsoDate(schedule.baselineLastServiceDate)
    ? schedule.baselineLastServiceDate
    : null
  const manualOdo = isValidNonNegativeNumber(schedule.baselineLastServiceOdometerKm)
    ? schedule.baselineLastServiceOdometerKm
    : null

  const recordDate =
    latestRecord && parseStrictIsoDate(latestRecord.serviceDate) ? latestRecord.serviceDate : null
  const recordOdo = latestRecordWithOdo?.odometerKm ?? null

  let lastServiceDate: string | null = null
  let dateFromRecord = false
  let dateFromManual = false

  if (recordDate && manualDate) {
    if (recordDate >= manualDate) {
      lastServiceDate = recordDate
      dateFromRecord = true
    } else {
      lastServiceDate = manualDate
      dateFromManual = true
    }
  } else if (recordDate) {
    lastServiceDate = recordDate
    dateFromRecord = true
  } else if (manualDate) {
    lastServiceDate = manualDate
    dateFromManual = true
  }

  let lastServiceOdometerKm: number | null = null
  let odoFromRecord = false
  let odoFromManual = false

  if (recordOdo !== null && manualOdo !== null) {
    // Prefer the latest linked service record unless manual baseline is strictly newer by date
    if (manualDate && recordDate && manualDate > recordDate) {
      lastServiceOdometerKm = manualOdo
      odoFromManual = true
    } else {
      lastServiceOdometerKm = recordOdo
      odoFromRecord = true
    }
  } else if (recordOdo !== null) {
    lastServiceOdometerKm = recordOdo
    odoFromRecord = true
  } else if (manualOdo !== null) {
    lastServiceOdometerKm = manualOdo
    odoFromManual = true
  }

  const usedRecord = dateFromRecord || odoFromRecord
  const usedManual = dateFromManual || odoFromManual

  const source =
    usedRecord && usedManual
      ? 'mixed'
      : usedRecord
        ? 'service_record'
        : usedManual
          ? 'manual_baseline'
          : 'none'

  return { lastServiceDate, lastServiceOdometerKm, source }
}

export function evaluateMaintenanceSchedule(
  schedule: MaintenanceSchedule,
  records: MaintenanceRecord[],
  currentOdometerKm: number | null,
  options: EvaluateOptions = {},
): EvaluatedSchedule {
  const todayIso = options.today ?? format(new Date(), 'yyyy-MM-dd')
  const todayDate = parseStrictIsoDate(todayIso) ?? new Date()
  const thresholdKm = isValidNonNegativeNumber(schedule.dueSoonThresholdKm)
    ? schedule.dueSoonThresholdKm
    : (options.defaultDueSoonKm ?? DEFAULT_DUE_SOON_KM)
  const thresholdDays = isValidNonNegativeNumber(schedule.dueSoonThresholdDays)
    ? schedule.dueSoonThresholdDays
    : (options.defaultDueSoonDays ?? DEFAULT_DUE_SOON_DAYS)

  const baseline = resolveEffectiveBaseline(schedule, records)

  const intervalKm = isValidPositiveNumber(schedule.intervalKm) ? schedule.intervalKm : null
  const intervalMonths = isValidPositiveNumber(schedule.intervalMonths)
    ? schedule.intervalMonths
    : null

  // Evaluate mileage dimension
  let mileage: MileageEvaluation
  if (intervalKm === null) {
    mileage = {
      status: 'not_configured',
      intervalKm: null,
      thresholdKm,
      lastServiceOdometerKm: baseline.lastServiceOdometerKm,
      nextDueOdometerKm: null,
      remainingKm: null,
      missingReason: null,
    }
  } else if (baseline.lastServiceOdometerKm === null && !isValidNonNegativeNumber(currentOdometerKm)) {
    mileage = {
      status: 'missing_data',
      intervalKm,
      thresholdKm,
      lastServiceOdometerKm: null,
      nextDueOdometerKm: null,
      remainingKm: null,
      missingReason: 'Missing both current vehicle mileage and last service mileage.',
    }
  } else if (baseline.lastServiceOdometerKm === null) {
    mileage = {
      status: 'missing_data',
      intervalKm,
      thresholdKm,
      lastServiceOdometerKm: null,
      nextDueOdometerKm: null,
      remainingKm: null,
      missingReason: 'Last service mileage is unknown.',
    }
  } else if (!isValidNonNegativeNumber(currentOdometerKm)) {
    const nextDue = baseline.lastServiceOdometerKm + intervalKm
    mileage = {
      status: 'missing_data',
      intervalKm,
      thresholdKm,
      lastServiceOdometerKm: baseline.lastServiceOdometerKm,
      nextDueOdometerKm: nextDue,
      remainingKm: null,
      missingReason: 'Current vehicle odometer reading is missing.',
    }
  } else {
    const nextDue = baseline.lastServiceOdometerKm + intervalKm
    const remainingKm = nextDue - currentOdometerKm
    let dimStatus: Exclude<DimensionStatus, 'missing_data' | 'not_configured'>
    if (remainingKm < 0) {
      dimStatus = 'overdue'
    } else if (remainingKm === 0) {
      dimStatus = 'due'
    } else if (remainingKm <= thresholdKm) {
      dimStatus = 'due_soon'
    } else {
      dimStatus = 'up_to_date'
    }

    mileage = {
      status: dimStatus,
      intervalKm,
      thresholdKm,
      lastServiceOdometerKm: baseline.lastServiceOdometerKm,
      nextDueOdometerKm: nextDue,
      remainingKm,
      missingReason: null,
    }
  }

  // Evaluate time dimension
  let time: TimeEvaluation
  if (intervalMonths === null) {
    time = {
      status: 'not_configured',
      intervalMonths: null,
      thresholdDays,
      lastServiceDate: baseline.lastServiceDate,
      nextDueDate: null,
      remainingDays: null,
      missingReason: null,
    }
  } else {
    const lastDateParsed = parseStrictIsoDate(baseline.lastServiceDate)
    if (!lastDateParsed) {
      time = {
        status: 'missing_data',
        intervalMonths,
        thresholdDays,
        lastServiceDate: null,
        nextDueDate: null,
        remainingDays: null,
        missingReason: 'Last service date is unknown.',
      }
    } else {
      const nextDueParsed = addMonths(lastDateParsed, intervalMonths)
      const nextDueDate = format(nextDueParsed, 'yyyy-MM-dd')
      const remainingDays = differenceInCalendarDays(nextDueParsed, todayDate)

      let dimStatus: Exclude<DimensionStatus, 'missing_data' | 'not_configured'>
      if (remainingDays < 0) {
        dimStatus = 'overdue'
      } else if (remainingDays === 0) {
        dimStatus = 'due'
      } else if (remainingDays <= thresholdDays) {
        dimStatus = 'due_soon'
      } else {
        dimStatus = 'up_to_date'
      }

      time = {
        status: dimStatus,
        intervalMonths,
        thresholdDays,
        lastServiceDate: baseline.lastServiceDate,
        nextDueDate,
        remainingDays,
        missingReason: null,
      }
    }
  }

  const missingDataReasons: string[] = []
  if (mileage.missingReason) missingDataReasons.push(mileage.missingReason)
  if (time.missingReason) missingDataReasons.push(time.missingReason)

  if (!schedule.isActive) {
    return {
      schedule,
      status: 'inactive',
      effectiveLastServiceDate: baseline.lastServiceDate,
      effectiveLastServiceOdometerKm: baseline.lastServiceOdometerKm,
      baselineSource: baseline.source,
      mileage,
      time,
      missingDataReasons: [],
    }
  }

  if (intervalKm === null && intervalMonths === null) {
    return {
      schedule,
      status: 'unknown',
      effectiveLastServiceDate: baseline.lastServiceDate,
      effectiveLastServiceOdometerKm: baseline.lastServiceOdometerKm,
      baselineSource: baseline.source,
      mileage,
      time,
      missingDataReasons: ['Configure a mileage interval, a time interval, or both.'],
    }
  }

  const evaluableStatuses: Exclude<DimensionStatus, 'missing_data' | 'not_configured'>[] = []
  if (
    mileage.status !== 'not_configured' &&
    mileage.status !== 'missing_data'
  ) {
    evaluableStatuses.push(mileage.status)
  }
  if (time.status !== 'not_configured' && time.status !== 'missing_data') {
    evaluableStatuses.push(time.status)
  }

  let status: MaintenanceStatus
  if (evaluableStatuses.length === 0) {
    status = 'unknown'
  } else {
    status = evaluableStatuses.reduce((worst, candidate) =>
      STATUS_SEVERITY[candidate] > STATUS_SEVERITY[worst] ? candidate : worst,
    )
  }

  return {
    schedule,
    status,
    effectiveLastServiceDate: baseline.lastServiceDate,
    effectiveLastServiceOdometerKm: baseline.lastServiceOdometerKm,
    baselineSource: baseline.source,
    mileage,
    time,
    missingDataReasons,
  }
}

export function evaluateVehicleSchedules(
  schedules: MaintenanceSchedule[],
  records: MaintenanceRecord[],
  currentOdometerKm: number | null,
  options: EvaluateOptions = {},
): {
  items: EvaluatedSchedule[]
  counts: MaintenanceSummaryCounts
} {
  const items = schedules
    .map((schedule) => evaluateMaintenanceSchedule(schedule, records, currentOdometerKm, options))
    .sort((a, b) => {
      if (SORT_PRIORITY[a.status] !== SORT_PRIORITY[b.status]) {
        return SORT_PRIORITY[a.status] - SORT_PRIORITY[b.status]
      }
      // Secondary sort by closest remaining mileage or days
      const aRemKm = a.mileage.remainingKm ?? Number.POSITIVE_INFINITY
      const bRemKm = b.mileage.remainingKm ?? Number.POSITIVE_INFINITY
      if (aRemKm !== bRemKm) {
        return aRemKm - bRemKm
      }
      const aRemDays = a.time.remainingDays ?? Number.POSITIVE_INFINITY
      const bRemDays = b.time.remainingDays ?? Number.POSITIVE_INFINITY
      if (aRemDays !== bRemDays) {
        return aRemDays - bRemDays
      }
      return a.schedule.itemName.localeCompare(b.schedule.itemName)
    })

  const counts: MaintenanceSummaryCounts = {
    total: items.length,
    overdue: 0,
    due: 0,
    dueSoon: 0,
    upToDate: 0,
    unknown: 0,
    inactive: 0,
  }

  for (const item of items) {
    switch (item.status) {
      case 'overdue':
        counts.overdue += 1
        break
      case 'due':
        counts.due += 1
        break
      case 'due_soon':
        counts.dueSoon += 1
        break
      case 'up_to_date':
        counts.upToDate += 1
        break
      case 'unknown':
        counts.unknown += 1
        break
      case 'inactive':
        counts.inactive += 1
        break
    }
  }

  return { items, counts }
}
