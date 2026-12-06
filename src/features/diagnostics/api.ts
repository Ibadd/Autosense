import type { Database, Json } from '@/lib/database.types'
import { toError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type {
  AiDiagnosticResult,
  DeterministicSafetyFlag,
  DiagnosticSession,
  SafetyTriageLevel,
} from '@/types/domain'

type DiagnosticRow = Database['public']['Tables']['diagnostic_sessions']['Row']

function mapDiagnosticRow(row: DiagnosticRow): DiagnosticSession {
  return {
    id: row.id,
    ownerId: row.owner_id,
    vehicleId: row.vehicle_id,
    linkedObdSessionId: row.linked_obd_session_id,
    symptoms: row.symptoms,
    symptomTags: Array.isArray(row.symptom_tags) ? row.symptom_tags : [],
    drivingContext: row.driving_context,
    safetyTriage: row.safety_triage,
    dtcCodes: Array.isArray(row.dtc_codes) ? row.dtc_codes : [],
    deterministicFlags: Array.isArray(row.deterministic_flags)
      ? (row.deterministic_flags as unknown as DeterministicSafetyFlag[])
      : [],
    aiResult: (row.ai_result ?? {}) as unknown as AiDiagnosticResult,
    modelUsed: row.model_used,
    createdAt: row.created_at,
  }
}

export async function listDiagnosticSessions(vehicleId: string): Promise<DiagnosticSession[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('diagnostic_sessions')
    .select('*')
    .eq('vehicle_id', vehicleId)
    .order('created_at', { ascending: false })

  if (error) {
    throw toError(error, 'Unable to load diagnostic history.')
  }
  return (data ?? []).map(mapDiagnosticRow)
}

export interface CreateDiagnosticSessionInput {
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
}

export async function createDiagnosticSession(
  input: CreateDiagnosticSessionInput,
): Promise<DiagnosticSession> {
  if (!supabase) {
    throw new Error('Supabase is not configured.')
  }

  const { data, error } = await supabase
    .from('diagnostic_sessions')
    .insert({
      vehicle_id: input.vehicleId,
      linked_obd_session_id: input.linkedObdSessionId,
      symptoms: input.symptoms,
      symptom_tags: input.symptomTags,
      driving_context: input.drivingContext,
      safety_triage: input.safetyTriage,
      dtc_codes: input.dtcCodes,
      deterministic_flags: input.deterministicFlags as unknown as Json,
      ai_result: input.aiResult as unknown as Json,
      model_used: input.modelUsed,
    })
    .select('*')
    .single()

  if (error) {
    throw toError(error, 'Unable to save diagnostic session.')
  }
  return mapDiagnosticRow(data)
}

export async function deleteDiagnosticSession(sessionId: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured.')
  }
  const { error } = await supabase
    .from('diagnostic_sessions')
    .delete()
    .eq('id', sessionId)

  if (error) {
    throw toError(error, 'Unable to delete diagnostic session.')
  }
}
