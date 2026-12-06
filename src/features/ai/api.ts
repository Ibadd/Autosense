import { validateReceiptFile } from '@/features/maintenance/schemas'
import { parseAiDiagnosticResult } from '@/lib/ai/diagnosticsSchema'
import {
  parseAiMaintenanceInsights,
  type AiMaintenanceInsights,
} from '@/lib/ai/insightsSchema'
import {
  parseReceiptExtraction,
  parseSmartServiceExtraction,
  type ReceiptExtraction,
  type SmartServiceExtraction,
} from '@/lib/ai/schemas'
import { getTodayIsoDate } from '@/lib/format'
import type { AppLanguage } from '@/lib/i18n/translations'
import { supabase } from '@/lib/supabase'
import type {
  AiDiagnosticResult,
  AiFeatureName,
  MaintenanceSchedule,
  SafetyTriageLevel,
} from '@/types/domain'

async function recordAiUsageBestEffort(feature: AiFeatureName, modelUsed?: string | null) {
  if (!supabase) return
  try {
    await supabase.from('ai_usage_logs').insert({
      feature,
      model_used: modelUsed ?? null,
    })
  } catch {
    // Usage telemetry must never block user-facing AI features
  }
}

export interface AiExtractionMeta {
  provider: string
  model: string
}

export class AiFeatureError extends Error {
  readonly code: string

  constructor(message: string, code: string) {
    super(message)
    this.name = 'AiFeatureError'
    this.code = code
  }
}

async function parseEdgeFunctionError(error: unknown, fallbackMessage: string): Promise<AiFeatureError> {
  if (error && typeof error === 'object' && 'context' in error) {
    const ctx = (error as { context?: unknown }).context
    if (ctx instanceof Response) {
      try {
        const body = (await ctx.clone().json()) as { error?: string; code?: string }
        if (body?.error) {
          return new AiFeatureError(body.error, body.code ?? 'EDGE_FUNCTION_ERROR')
        }
      } catch {
        // Ignore JSON parse failure and fall through to status handling
      }
      if (ctx.status === 404) {
        return new AiFeatureError(
          'AI Edge Function is not deployed on your Supabase project yet.',
          'FUNCTION_NOT_DEPLOYED',
        )
      }
      if (ctx.status === 503) {
        return new AiFeatureError(
          'AI API key secret is not configured on Supabase yet.',
          'AI_NOT_CONFIGURED',
        )
      }
    }
  }

  if (error instanceof AiFeatureError) return error
  if (error instanceof Error && error.message.trim().length > 0) {
    const msg = error.message
    if (msg.toLowerCase().includes('failed to send a request to the edge function')) {
      return new AiFeatureError(
        'Could not reach the Supabase AI Edge Function. Deploy it with `npx supabase functions deploy` first.',
        'FUNCTION_UNREACHABLE',
      )
    }
    return new AiFeatureError(msg, 'AI_REQUEST_FAILED')
  }

  return new AiFeatureError(fallbackMessage, 'AI_REQUEST_FAILED')
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Unable to read receipt file.'))
        return
      }
      const commaIndex = reader.result.indexOf(',')
      resolve(commaIndex >= 0 ? reader.result.slice(commaIndex + 1) : reader.result)
    }
    reader.onerror = () => reject(new Error('Unable to read receipt file.'))
    reader.readAsDataURL(file)
  })
}

export async function extractSmartServiceEntry(params: {
  prompt: string
  defaultCurrency: string
  language: AppLanguage
  schedules: MaintenanceSchedule[]
}): Promise<{ extraction: SmartServiceExtraction; meta: AiExtractionMeta | null }> {
  if (!supabase) {
    throw new AiFeatureError('Supabase is not configured.', 'SUPABASE_NOT_CONFIGURED')
  }

  const { data, error } = await supabase.functions.invoke('ai-smart-service-entry', {
    body: {
      prompt: params.prompt,
      defaultCurrency: params.defaultCurrency,
      todayIso: getTodayIsoDate(),
      language: params.language,
      schedules: params.schedules.map((s) => ({
        id: s.id,
        itemName: s.itemName,
        category: s.category,
      })),
    },
  })

  if (error) {
    throw await parseEdgeFunctionError(error, 'Unable to extract maintenance details.')
  }

  const payload = data as { extraction?: unknown; meta?: AiExtractionMeta } | null
  if (!payload || !payload.extraction) {
    throw new AiFeatureError(
      'AI service returned an empty extraction response.',
      'INVALID_EXTRACTION',
    )
  }

  const extraction = parseSmartServiceExtraction(
    payload.extraction,
    params.schedules,
    params.defaultCurrency,
  )

  void recordAiUsageBestEffort('smart_service_entry', payload.meta?.model)

  return {
    extraction,
    meta: payload.meta ?? null,
  }
}

export async function extractReceiptData(params: {
  file: File
  defaultCurrency: string
  language: AppLanguage
  schedules: MaintenanceSchedule[]
}): Promise<{ extraction: ReceiptExtraction; meta: AiExtractionMeta | null }> {
  if (!supabase) {
    throw new AiFeatureError('Supabase is not configured.', 'SUPABASE_NOT_CONFIGURED')
  }

  const validationError = validateReceiptFile(params.file)
  if (validationError) {
    throw new AiFeatureError(validationError, 'INVALID_FILE')
  }

  const fileBase64 = await fileToBase64(params.file)

  const { data, error } = await supabase.functions.invoke('ai-extract-receipt', {
    body: {
      mimeType: params.file.type,
      fileBase64,
      fileName: params.file.name,
      defaultCurrency: params.defaultCurrency,
      language: params.language,
      schedules: params.schedules.map((s) => ({
        id: s.id,
        itemName: s.itemName,
        category: s.category,
      })),
    },
  })

  if (error) {
    throw await parseEdgeFunctionError(error, 'Unable to extract receipt details.')
  }

  const payload = data as { extraction?: unknown; meta?: AiExtractionMeta } | null
  if (!payload || !payload.extraction) {
    throw new AiFeatureError(
      'AI service returned an empty receipt extraction response.',
      'INVALID_EXTRACTION',
    )
  }

  const extraction = parseReceiptExtraction(
    payload.extraction,
    params.schedules,
    params.defaultCurrency,
  )

  void recordAiUsageBestEffort('extract_receipt', payload.meta?.model)

  return {
    extraction,
    meta: payload.meta ?? null,
  }
}

export async function fetchAiMaintenanceInsights(params: {
  vehicleLabel: string
  language: AppLanguage
  snapshot: Record<string, unknown>
}): Promise<{ insights: AiMaintenanceInsights; meta: AiExtractionMeta | null }> {
  if (!supabase) {
    throw new AiFeatureError('Supabase is not configured.', 'SUPABASE_NOT_CONFIGURED')
  }

  const { data, error } = await supabase.functions.invoke('ai-maintenance-insights', {
    body: {
      vehicleLabel: params.vehicleLabel,
      language: params.language,
      snapshot: params.snapshot,
    },
  })

  if (error) {
    throw await parseEdgeFunctionError(error, 'Unable to generate AI maintenance insights.')
  }

  const payload = data as { insights?: unknown; meta?: AiExtractionMeta } | null
  if (!payload || !payload.insights) {
    throw new AiFeatureError(
      'AI service returned an empty insights response.',
      'INVALID_EXTRACTION',
    )
  }

  void recordAiUsageBestEffort('maintenance_insights', payload.meta?.model)

  return {
    insights: parseAiMaintenanceInsights(payload.insights),
    meta: payload.meta ?? null,
  }
}

export async function runAiVehicleDiagnostics(params: {
  vehicleLabel: string
  language: AppLanguage
  symptoms: string
  symptomTags: string[]
  drivingContext: string | null
  dtcCodes: string[]
  deterministicTriage: SafetyTriageLevel
  snapshot: Record<string, unknown>
}): Promise<{ diagnosis: AiDiagnosticResult; meta: AiExtractionMeta | null }> {
  if (!supabase) {
    throw new AiFeatureError('Supabase is not configured.', 'SUPABASE_NOT_CONFIGURED')
  }

  const { data, error } = await supabase.functions.invoke('ai-vehicle-diagnostics', {
    body: {
      vehicleLabel: params.vehicleLabel,
      language: params.language,
      symptoms: params.symptoms,
      symptomTags: params.symptomTags,
      drivingContext: params.drivingContext,
      dtcCodes: params.dtcCodes,
      deterministicTriage: params.deterministicTriage,
      snapshot: params.snapshot,
    },
  })

  if (error) {
    throw await parseEdgeFunctionError(error, 'Unable to run AI diagnostic triage.')
  }

  const payload = data as { diagnosis?: unknown; meta?: AiExtractionMeta } | null
  if (!payload || !payload.diagnosis) {
    throw new AiFeatureError(
      'AI service returned an empty diagnostic triage response.',
      'INVALID_EXTRACTION',
    )
  }

  void recordAiUsageBestEffort('vehicle_diagnostics', payload.meta?.model)

  return {
    diagnosis: parseAiDiagnosticResult(payload.diagnosis, params.deterministicTriage),
    meta: payload.meta ?? null,
  }
}
