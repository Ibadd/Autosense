import { requireAuthenticatedUser } from '../_shared/auth.ts'
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts'
import { generateStructuredJson, LlmConfigError } from '../_shared/llm.ts'

const ALLOWED_SYMPTOM_TAGS = new Set([
  'check_engine_light',
  'flashing_cel',
  'overheating',
  'brake_issue',
  'oil_pressure_light',
  'fluid_leak',
  'smoke_or_smell',
  'vibration_or_noise',
  'rough_idle_or_misfire',
  'hard_start_or_battery',
  'transmission_slip',
  'steering_pull',
])

const ALLOWED_TRIAGE = new Set(['stop_driving_now', 'inspect_soon', 'monitor_and_plan'])
const DTC_REGEX = /^[PBCU][0-9A-F]{4}$/

interface VehicleDiagnosticsRequest {
  language?: 'en' | 'id'
  vehicleLabel?: string
  symptoms?: string
  symptomTags?: string[]
  drivingContext?: string | null
  dtcCodes?: string[]
  deterministicTriage?: string
  snapshot?: Record<string, unknown>
}

function buildSystemPrompt(language: 'en' | 'id', minTriage: string): string {
  const langInstruction =
    language === 'id'
      ? 'Write ALL user-facing strings in clear, natural Bahasa Indonesia.'
      : 'Write ALL user-facing strings in clear, plain English.'

  return `You are AutoSense Diagnostic Triage Assistant (Phase 6). You help a vehicle owner prepare for mechanical inspection by organizing symptoms, OBD-II codes/sensor readings, and maintenance history.

MANDATORY SAFETY CONTROLS (Section 10.4 — NEVER VIOLATE):
1. Return ONLY a single valid JSON object matching the exact schema below.
2. NEVER claim to identify a failed component with certainty based solely on symptoms, error codes, or sensor summaries. Always frame causes as hypotheses requiring physical verification.
3. For every item in "possibleCauses", "likelihood" MUST ONLY be "low" or "moderate" (never "high" or "certain"). Every hypothesis MUST include a clear "uncertaintyNote" stating why it cannot be confirmed remotely.
4. Always list what information is missing ("missingInformation") before a mechanic could confirm any root cause.
5. Separate "recommendedPhysicalChecks" into safe non-invasive visual checks ("owner_visual_only", e.g., checking coolant reservoir level when engine is cold) vs steps requiring tools/lifts/diagnostics ("qualified_mechanic"). NEVER suggest dangerous DIY work (such as opening a hot radiator cap, driving with brake failure, or working under an unsupported car).
6. Ground all "observedEvidence" strictly in the provided user symptoms, OBD-II data, and maintenance snapshot. NEVER fabricate dates, mileage, sensor values, or manufacturer intervals.
7. The deterministic safety pre-check set minimum safety triage to "${minTriage}". You may escalate severity if warranted, but NEVER downgrade below "${minTriage}".
8. Always include a clear "disclaimer" stating that AI diagnostic triage is uncertain and never replaces a qualified mechanic's physical inspection.
9. ${langInstruction}

REQUIRED JSON SCHEMA:
{
  "safetyTriage": "stop_driving_now" | "inspect_soon" | "monitor_and_plan",
  "safetyReason": string,
  "summary": string,
  "observedEvidence": string[],
  "possibleCauses": [
    {
      "title": string,
      "likelihood": "low" | "moderate",
      "rationale": string,
      "supportingEvidence": string[],
      "uncertaintyNote": string
    }
  ],
  "missingInformation": string[],
  "recommendedPhysicalChecks": [
    {
      "step": string,
      "performer": "owner_visual_only" | "qualified_mechanic",
      "why": string
    }
  ],
  "disclaimer": string
}`
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405, 'METHOD_NOT_ALLOWED')
  }

  const authResult = await requireAuthenticatedUser(req)
  if ('error' in authResult) {
    return errorResponse(authResult.error, authResult.status, 'UNAUTHORIZED')
  }

  let body: VehicleDiagnosticsRequest
  try {
    body = (await req.json()) as VehicleDiagnosticsRequest
  } catch {
    return errorResponse('Invalid JSON request body.', 400, 'INVALID_BODY')
  }

  const symptoms = typeof body.symptoms === 'string' ? body.symptoms.trim() : ''
  if (symptoms.length < 5) {
    return errorResponse(
      'Please describe the vehicle symptoms (at least 5 characters).',
      400,
      'MISSING_SYMPTOMS',
    )
  }
  if (symptoms.length > 2000) {
    return errorResponse('Symptom description is too long (max 2000 characters).', 400, 'SYMPTOMS_TOO_LONG')
  }

  const language = body.language === 'id' ? 'id' : 'en'
  const safeTags = Array.isArray(body.symptomTags)
    ? Array.from(new Set(body.symptomTags.filter((tag) => typeof tag === 'string' && ALLOWED_SYMPTOM_TAGS.has(tag))))
    : []
  const safeDtcs = Array.isArray(body.dtcCodes)
    ? Array.from(
        new Set(
          body.dtcCodes
            .filter((code) => typeof code === 'string')
            .map((code) => code.trim().toUpperCase())
            .filter((code) => DTC_REGEX.test(code)),
        ),
      ).slice(0, 25)
    : []
  const drivingContext =
    typeof body.drivingContext === 'string' ? body.drivingContext.trim().slice(0, 400) : ''
  const minTriage =
    typeof body.deterministicTriage === 'string' && ALLOWED_TRIAGE.has(body.deterministicTriage)
      ? body.deterministicTriage
      : 'monitor_and_plan'

  const snapshotPayload =
    body.snapshot && typeof body.snapshot === 'object' ? JSON.stringify(body.snapshot) : '{}'
  if (snapshotPayload.length > 25_000) {
    return errorResponse('Vehicle diagnostic context payload is too large.', 413, 'SNAPSHOT_TOO_LARGE')
  }

  const userPrompt = [
    body.vehicleLabel ? `Vehicle: ${body.vehicleLabel.slice(0, 120)}` : 'Vehicle: User vehicle',
    `User-reported symptoms: ${symptoms}`,
    safeTags.length > 0 ? `Selected symptom indicators: ${safeTags.join(', ')}` : 'Selected symptom indicators: none',
    drivingContext ? `Driving context / when it happens: ${drivingContext}` : 'Driving context: not specified',
    safeDtcs.length > 0 ? `OBD-II DTC codes provided: ${safeDtcs.join(', ')}` : 'OBD-II DTC codes provided: none',
    `Deterministic safety pre-check level: ${minTriage}`,
    `Vehicle maintenance & telemetry context JSON:\n${snapshotPayload}`,
  ].join('\n\n')

  try {
    const result = await generateStructuredJson({
      systemPrompt: buildSystemPrompt(language, minTriage),
      userPrompt,
      timeoutMs: 22_000,
    })

    return jsonResponse({
      diagnosis: result.parsed,
      meta: {
        provider: result.provider,
        model: result.model,
      },
    })
  } catch (err) {
    if (err instanceof LlmConfigError) {
      return errorResponse(err.message, err.status, err.code)
    }
    const message = err instanceof Error ? err.message : 'Unable to run diagnostic triage.'
    return errorResponse(message, 500, 'INTERNAL_ERROR')
  }
})
