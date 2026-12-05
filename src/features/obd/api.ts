import type { Database, Json } from '@/lib/database.types'
import { toError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type {
  ObdImportSession,
  ObdSamplePoint,
  ObdSummaryMetrics,
} from '@/types/domain'

type ObdRow = Database['public']['Tables']['obd_import_sessions']['Row']

function mapObdRow(row: ObdRow): ObdImportSession {
  return {
    id: row.id,
    ownerId: row.owner_id,
    vehicleId: row.vehicle_id,
    fileName: row.file_name,
    sourceApp: row.source_app,
    recordedAt: row.recorded_at,
    rowCount: row.row_count,
    dtcCodes: Array.isArray(row.dtc_codes) ? row.dtc_codes : [],
    summaryMetrics: (row.summary_metrics ?? {}) as unknown as ObdSummaryMetrics,
    samples: Array.isArray(row.samples) ? (row.samples as unknown as ObdSamplePoint[]) : [],
    notes: row.notes,
    createdAt: row.created_at,
  }
}

export async function listObdSessions(vehicleId: string): Promise<ObdImportSession[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('obd_import_sessions')
    .select('*')
    .eq('vehicle_id', vehicleId)
    .order('recorded_at', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    throw toError(error, 'Unable to load OBD-II sessions.')
  }
  return (data ?? []).map(mapObdRow)
}

export interface CreateObdSessionInput {
  vehicleId: string
  fileName: string
  sourceApp: string | null
  recordedAt: string
  rowCount: number
  dtcCodes: string[]
  summaryMetrics: ObdSummaryMetrics
  samples: ObdSamplePoint[]
  notes: string | null
}

export async function createObdSession(
  input: CreateObdSessionInput,
): Promise<ObdImportSession> {
  if (!supabase) {
    throw new Error('Supabase is not configured.')
  }

  const { data, error } = await supabase
    .from('obd_import_sessions')
    .insert({
      vehicle_id: input.vehicleId,
      file_name: input.fileName,
      source_app: input.sourceApp,
      recorded_at: input.recordedAt,
      row_count: input.rowCount,
      dtc_codes: input.dtcCodes,
      summary_metrics: input.summaryMetrics as unknown as Json,
      samples: input.samples as unknown as Json,
      notes: input.notes,
    })
    .select('*')
    .single()

  if (error) {
    throw toError(error, 'Unable to save OBD-II session.')
  }
  return mapObdRow(data)
}

export async function deleteObdSession(sessionId: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured.')
  }
  const { error } = await supabase
    .from('obd_import_sessions')
    .delete()
    .eq('id', sessionId)

  if (error) {
    throw toError(error, 'Unable to delete OBD-II session.')
  }
}
