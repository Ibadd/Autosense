import type { Database } from '@/lib/database.types'
import { toError } from '@/lib/errors'
import { requireSupabase } from '@/lib/supabase'
import type { OdometerReading } from '@/types/domain'
import type { OdometerFormValues } from '@/features/odometer/validation'

type OdometerRow = Database['public']['Tables']['odometer_readings']['Row']

export function mapOdometerRow(row: OdometerRow): OdometerReading {
  return {
    id: row.id,
    ownerId: row.owner_id,
    vehicleId: row.vehicle_id,
    maintenanceRecordId: row.maintenance_record_id,
    readingDate: row.reading_date,
    odometerKm: row.odometer_km,
    source: row.source,
    notes: row.notes,
    createdAt: row.created_at,
  }
}

export async function listOdometerReadings(vehicleId: string): Promise<OdometerReading[]> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('odometer_readings')
    .select('*')
    .eq('vehicle_id', vehicleId)
    .order('reading_date', { ascending: false })
    .order('odometer_km', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw toError(error, 'Odometer request failed.')
  return (data ?? []).map(mapOdometerRow)
}

export async function createOdometerReading(
  ownerId: string,
  vehicleId: string,
  values: OdometerFormValues,
): Promise<OdometerReading> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('odometer_readings')
    .insert({
      owner_id: ownerId,
      vehicle_id: vehicleId,
      reading_date: values.readingDate,
      odometer_km: values.odometerKm,
      source: 'manual',
      notes: values.notes ?? null,
    })
    .select('*')
    .single()

  if (error) throw toError(error, 'Odometer request failed.')
  return mapOdometerRow(data)
}

export async function updateOdometerReading(
  readingId: string,
  values: OdometerFormValues,
): Promise<OdometerReading> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('odometer_readings')
    .update({
      reading_date: values.readingDate,
      odometer_km: values.odometerKm,
      notes: values.notes ?? null,
    })
    .eq('id', readingId)
    .select('*')
    .single()

  if (error) throw toError(error, 'Odometer request failed.')
  return mapOdometerRow(data)
}

export async function deleteOdometerReading(readingId: string): Promise<void> {
  const supabase = requireSupabase()
  const { error } = await supabase.from('odometer_readings').delete().eq('id', readingId)
  if (error) throw toError(error, 'Odometer request failed.')
}
