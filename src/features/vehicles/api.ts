import type { Database } from '@/lib/database.types'
import { toError } from '@/lib/errors'
import { getTodayIsoDate } from '@/lib/format'
import { requireSupabase } from '@/lib/supabase'
import type { Vehicle } from '@/types/domain'
import type { VehicleFormValues } from '@/features/vehicles/schemas'

type VehicleRow = Database['public']['Tables']['vehicles']['Row']

export function mapVehicleRow(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    ownerId: row.owner_id,
    make: row.make,
    model: row.model,
    modelYear: row.model_year,
    nickname: row.nickname,
    licensePlate: row.license_plate,
    variant: row.variant,
    engine: row.engine,
    transmission: row.transmission,
    fuelType: row.fuel_type,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function listVehicles(): Promise<Vehicle[]> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('vehicles')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw toError(error, 'Failed to load vehicles.')
  return (data ?? []).map(mapVehicleRow)
}

export async function createVehicle(ownerId: string, values: VehicleFormValues): Promise<Vehicle> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('vehicles')
    .insert({
      owner_id: ownerId,
      make: values.make,
      model: values.model,
      model_year: values.modelYear ?? null,
      nickname: values.nickname ?? null,
      license_plate: values.licensePlate ?? null,
      variant: values.variant ?? null,
      engine: values.engine ?? null,
      transmission: values.transmission ?? null,
      fuel_type: values.fuelType ?? null,
    })
    .select('*')
    .single()

  if (error) throw toError(error, 'Failed to load vehicles.')
  const vehicle = mapVehicleRow(data)

  if (values.initialOdometerKm !== null && values.initialOdometerKm !== undefined) {
    const { error: odoError } = await supabase.from('odometer_readings').insert({
      owner_id: ownerId,
      vehicle_id: vehicle.id,
      reading_date: getTodayIsoDate(),
      odometer_km: values.initialOdometerKm,
      source: 'manual',
      notes: 'Initial odometer reading',
    })
    if (odoError) throw toError(odoError, 'Vehicle saved, but failed to log initial odometer.')
  }

  return vehicle
}

export async function updateVehicle(
  vehicleId: string,
  values: VehicleFormValues,
): Promise<Vehicle> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('vehicles')
    .update({
      make: values.make,
      model: values.model,
      model_year: values.modelYear ?? null,
      nickname: values.nickname ?? null,
      license_plate: values.licensePlate ?? null,
      variant: values.variant ?? null,
      engine: values.engine ?? null,
      transmission: values.transmission ?? null,
      fuel_type: values.fuelType ?? null,
    })
    .eq('id', vehicleId)
    .select('*')
    .single()

  if (error) throw toError(error, 'Failed to load vehicles.')
  return mapVehicleRow(data)
}

export async function deleteVehicle(vehicleId: string): Promise<void> {
  const supabase = requireSupabase()
  const { error } = await supabase.from('vehicles').delete().eq('id', vehicleId)
  if (error) throw toError(error, 'Failed to load vehicles.')
}
