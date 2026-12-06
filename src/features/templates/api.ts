import type { Database, Json } from '@/lib/database.types'
import { toError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { parseTemplateItemsFromJson } from '@/lib/templates'
import type { MaintenanceTemplate, MaintenanceTemplateItem } from '@/types/domain'

type TemplateRow = Database['public']['Tables']['maintenance_templates']['Row']

function mapTemplateRow(row: TemplateRow): MaintenanceTemplate {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    vehicleMake: row.vehicle_make,
    vehicleModel: row.vehicle_model,
    yearRange: row.year_range,
    engineNotes: row.engine_notes,
    sourceReference: row.source_reference,
    items: parseTemplateItemsFromJson(row.items),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function listMaintenanceTemplates(): Promise<MaintenanceTemplate[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('maintenance_templates')
    .select('*')
    .order('updated_at', { ascending: false })

  if (error) {
    throw toError(error, 'Unable to load maintenance templates.')
  }
  return (data ?? []).map(mapTemplateRow)
}

export interface CreateMaintenanceTemplateInput {
  name: string
  vehicleMake: string | null
  vehicleModel: string | null
  yearRange: string | null
  engineNotes: string | null
  sourceReference: string
  items: MaintenanceTemplateItem[]
}

export async function createMaintenanceTemplate(
  input: CreateMaintenanceTemplateInput,
): Promise<MaintenanceTemplate> {
  if (!supabase) {
    throw new Error('Supabase is not configured.')
  }

  const { data, error } = await supabase
    .from('maintenance_templates')
    .insert({
      name: input.name.trim(),
      vehicle_make: input.vehicleMake?.trim() || null,
      vehicle_model: input.vehicleModel?.trim() || null,
      year_range: input.yearRange?.trim() || null,
      engine_notes: input.engineNotes?.trim() || null,
      source_reference: input.sourceReference.trim(),
      items: input.items as unknown as Json,
    })
    .select('*')
    .single()

  if (error) {
    throw toError(error, 'Unable to save maintenance template.')
  }
  return mapTemplateRow(data)
}

export async function deleteMaintenanceTemplate(templateId: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured.')
  }
  const { error } = await supabase
    .from('maintenance_templates')
    .delete()
    .eq('id', templateId)

  if (error) {
    throw toError(error, 'Unable to delete maintenance template.')
  }
}

export async function applyTemplateItemsToVehicle(
  vehicleId: string,
  items: MaintenanceTemplateItem[],
  sourceReference: string,
): Promise<number> {
  if (!supabase) {
    throw new Error('Supabase is not configured.')
  }
  if (items.length === 0) return 0

  const rows = items.map((item) => ({
    vehicle_id: vehicleId,
    item_name: item.itemName.trim(),
    category: item.category?.trim() || null,
    interval_km: item.intervalKm,
    interval_months: item.intervalMonths,
    due_soon_threshold_km: item.dueSoonThresholdKm,
    due_soon_threshold_days: item.dueSoonThresholdDays,
    schedule_source_note: item.scheduleSourceNote?.trim() || sourceReference.trim() || null,
    is_active: true,
  }))

  const { error } = await supabase.from('maintenance_schedules').insert(rows)
  if (error) {
    throw toError(error, 'Unable to apply maintenance template items.')
  }
  return rows.length
}
