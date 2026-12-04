import type { Database } from '@/lib/database.types'
import { toError } from '@/lib/errors'
import { requireSupabase } from '@/lib/supabase'
import type { MaintenanceRecord, MaintenanceSchedule } from '@/types/domain'
import {
  validateReceiptFile,
  type MaintenanceRecordFormValues,
  type MaintenanceScheduleFormValues,
} from '@/features/maintenance/schemas'

type ScheduleRow = Database['public']['Tables']['maintenance_schedules']['Row']
type RecordRow = Database['public']['Tables']['maintenance_records']['Row']

const RECEIPTS_BUCKET = 'receipts'

export function mapScheduleRow(row: ScheduleRow): MaintenanceSchedule {
  return {
    id: row.id,
    ownerId: row.owner_id,
    vehicleId: row.vehicle_id,
    itemName: row.item_name,
    category: row.category,
    intervalKm: row.interval_km,
    intervalMonths: row.interval_months,
    dueSoonThresholdKm: row.due_soon_threshold_km,
    dueSoonThresholdDays: row.due_soon_threshold_days,
    baselineLastServiceDate: row.baseline_last_service_date,
    baselineLastServiceOdometerKm: row.baseline_last_service_odometer_km,
    scheduleSourceNote: row.schedule_source_note,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function mapRecordRow(row: RecordRow): MaintenanceRecord {
  return {
    id: row.id,
    ownerId: row.owner_id,
    vehicleId: row.vehicle_id,
    maintenanceScheduleId: row.maintenance_schedule_id,
    serviceDate: row.service_date,
    odometerKm: row.odometer_km,
    title: row.title,
    category: row.category,
    description: row.description,
    workshopName: row.workshop_name,
    costAmount: row.cost_amount === null ? null : Number(row.cost_amount),
    currencyCode: row.currency_code,
    isCompleted: row.is_completed,
    receiptPath: row.receipt_path,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function sanitizeFilename(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_')
  return cleaned.slice(0, 80) || 'receipt'
}

export async function listMaintenanceSchedules(vehicleId: string): Promise<MaintenanceSchedule[]> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('maintenance_schedules')
    .select('*')
    .eq('vehicle_id', vehicleId)
    .order('created_at', { ascending: true })

  if (error) throw toError(error, 'Maintenance request failed.')
  return (data ?? []).map(mapScheduleRow)
}

export async function createMaintenanceSchedule(
  ownerId: string,
  vehicleId: string,
  values: MaintenanceScheduleFormValues,
): Promise<MaintenanceSchedule> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('maintenance_schedules')
    .insert({
      owner_id: ownerId,
      vehicle_id: vehicleId,
      item_name: values.itemName,
      category: values.category ?? null,
      interval_km: values.intervalKm ?? null,
      interval_months: values.intervalMonths ?? null,
      due_soon_threshold_km: values.dueSoonThresholdKm ?? null,
      due_soon_threshold_days: values.dueSoonThresholdDays ?? null,
      baseline_last_service_date: values.baselineLastServiceDate ?? null,
      baseline_last_service_odometer_km: values.baselineLastServiceOdometerKm ?? null,
      schedule_source_note: values.scheduleSourceNote ?? null,
      is_active: values.isActive,
    })
    .select('*')
    .single()

  if (error) throw toError(error, 'Maintenance request failed.')
  return mapScheduleRow(data)
}

export async function updateMaintenanceSchedule(
  scheduleId: string,
  values: MaintenanceScheduleFormValues,
): Promise<MaintenanceSchedule> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('maintenance_schedules')
    .update({
      item_name: values.itemName,
      category: values.category ?? null,
      interval_km: values.intervalKm ?? null,
      interval_months: values.intervalMonths ?? null,
      due_soon_threshold_km: values.dueSoonThresholdKm ?? null,
      due_soon_threshold_days: values.dueSoonThresholdDays ?? null,
      baseline_last_service_date: values.baselineLastServiceDate ?? null,
      baseline_last_service_odometer_km: values.baselineLastServiceOdometerKm ?? null,
      schedule_source_note: values.scheduleSourceNote ?? null,
      is_active: values.isActive,
    })
    .eq('id', scheduleId)
    .select('*')
    .single()

  if (error) throw toError(error, 'Maintenance request failed.')
  return mapScheduleRow(data)
}

export async function toggleMaintenanceScheduleActive(
  scheduleId: string,
  isActive: boolean,
): Promise<MaintenanceSchedule> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('maintenance_schedules')
    .update({ is_active: isActive })
    .eq('id', scheduleId)
    .select('*')
    .single()

  if (error) throw toError(error, 'Maintenance request failed.')
  return mapScheduleRow(data)
}

export async function deleteMaintenanceSchedule(scheduleId: string): Promise<void> {
  const supabase = requireSupabase()
  const { error } = await supabase.from('maintenance_schedules').delete().eq('id', scheduleId)
  if (error) throw toError(error, 'Maintenance request failed.')
}

export async function listMaintenanceRecords(vehicleId: string): Promise<MaintenanceRecord[]> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('maintenance_records')
    .select('*')
    .eq('vehicle_id', vehicleId)
    .order('service_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw toError(error, 'Maintenance request failed.')
  return (data ?? []).map(mapRecordRow)
}

async function uploadReceiptFile(
  ownerId: string,
  vehicleId: string,
  recordId: string,
  file: File,
): Promise<string> {
  const validationError = validateReceiptFile(file)
  if (validationError) {
    throw new Error(validationError)
  }

  const supabase = requireSupabase()
  const path = `${ownerId}/${vehicleId}/${recordId}/${Date.now()}-${sanitizeFilename(file.name)}`
  const { error } = await supabase.storage.from(RECEIPTS_BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  })
  if (error) throw toError(error, 'Maintenance request failed.')
  return path
}

async function removeReceiptFile(path: string | null | undefined): Promise<void> {
  if (!path) return
  const supabase = requireSupabase()
  await supabase.storage.from(RECEIPTS_BUCKET).remove([path])
}

export async function getReceiptSignedUrl(path: string): Promise<string> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.storage.from(RECEIPTS_BUCKET).createSignedUrl(path, 300)
  if (error) throw toError(error, 'Maintenance request failed.')
  return data.signedUrl
}

export async function createMaintenanceRecord(
  ownerId: string,
  vehicleId: string,
  values: MaintenanceRecordFormValues,
  receiptFile?: File | null,
): Promise<MaintenanceRecord> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('maintenance_records')
    .insert({
      owner_id: ownerId,
      vehicle_id: vehicleId,
      maintenance_schedule_id: values.maintenanceScheduleId ?? null,
      service_date: values.serviceDate,
      odometer_km: values.odometerKm ?? null,
      title: values.title,
      category: values.category ?? null,
      description: values.description ?? null,
      workshop_name: values.workshopName ?? null,
      cost_amount: values.costAmount ?? null,
      currency_code: values.costAmount !== null ? (values.currencyCode ?? 'USD') : values.currencyCode ?? null,
      is_completed: values.isCompleted,
      notes: values.notes ?? null,
    })
    .select('*')
    .single()

  if (error) throw toError(error, 'Maintenance request failed.')
  let record = mapRecordRow(data)

  if (receiptFile) {
    const receiptPath = await uploadReceiptFile(ownerId, vehicleId, record.id, receiptFile)
    const { data: updated, error: updateError } = await supabase
      .from('maintenance_records')
      .update({ receipt_path: receiptPath })
      .eq('id', record.id)
      .select('*')
      .single()
    if (updateError) {
      await removeReceiptFile(receiptPath)
      throw toError(updateError, 'Failed to attach uploaded receipt.')
    }
    record = mapRecordRow(updated)
  }

  if (values.syncOdometer && values.odometerKm !== null && values.odometerKm !== undefined) {
    const { error: odoError } = await supabase.from('odometer_readings').insert({
      owner_id: ownerId,
      vehicle_id: vehicleId,
      maintenance_record_id: record.id,
      reading_date: values.serviceDate,
      odometer_km: values.odometerKm,
      source: 'service_record',
      notes: `Logged with service: ${values.title}`,
    })
    if (odoError) throw toError(odoError, 'Service saved, but failed to log odometer reading.')
  }

  return record
}

export async function updateMaintenanceRecord(
  ownerId: string,
  existingRecord: MaintenanceRecord,
  values: MaintenanceRecordFormValues,
  options?: { receiptFile?: File | null; removeExistingReceipt?: boolean },
): Promise<MaintenanceRecord> {
  const supabase = requireSupabase()

  let nextReceiptPath = existingRecord.receiptPath
  let uploadedNewPath: string | null = null

  if (options?.receiptFile) {
    uploadedNewPath = await uploadReceiptFile(
      ownerId,
      existingRecord.vehicleId,
      existingRecord.id,
      options.receiptFile,
    )
    nextReceiptPath = uploadedNewPath
  } else if (options?.removeExistingReceipt) {
    nextReceiptPath = null
  }

  const { data, error } = await supabase
    .from('maintenance_records')
    .update({
      maintenance_schedule_id: values.maintenanceScheduleId ?? null,
      service_date: values.serviceDate,
      odometer_km: values.odometerKm ?? null,
      title: values.title,
      category: values.category ?? null,
      description: values.description ?? null,
      workshop_name: values.workshopName ?? null,
      cost_amount: values.costAmount ?? null,
      currency_code: values.costAmount !== null ? (values.currencyCode ?? 'USD') : values.currencyCode ?? null,
      is_completed: values.isCompleted,
      receipt_path: nextReceiptPath,
      notes: values.notes ?? null,
    })
    .eq('id', existingRecord.id)
    .select('*')
    .single()

  if (error) {
    if (uploadedNewPath) {
      await removeReceiptFile(uploadedNewPath)
    }
    throw error
  }

  if (
    existingRecord.receiptPath &&
    (uploadedNewPath || options?.removeExistingReceipt) &&
    existingRecord.receiptPath !== nextReceiptPath
  ) {
    await removeReceiptFile(existingRecord.receiptPath)
  }

  return mapRecordRow(data)
}

export async function deleteMaintenanceRecord(record: MaintenanceRecord): Promise<void> {
  const supabase = requireSupabase()
  const { error } = await supabase.from('maintenance_records').delete().eq('id', record.id)
  if (error) throw toError(error, 'Maintenance request failed.')
  if (record.receiptPath) {
    await removeReceiptFile(record.receiptPath)
  }
}
