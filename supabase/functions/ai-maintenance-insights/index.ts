import { requireAuthenticatedUser } from '../_shared/auth.ts'
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts'
import { generateStructuredJson, LlmConfigError } from '../_shared/llm.ts'

interface MaintenanceInsightsRequest {
  language?: 'en' | 'id'
  vehicleLabel?: string
  snapshot?: Record<string, unknown>
}

function buildSystemPrompt(language: 'en' | 'id'): string {
  const langInstruction =
    language === 'id'
      ? 'Write ALL strings in clear, natural Bahasa Indonesia.'
      : 'Write ALL strings in clear, plain English.'

  return `You are AutoSense Maintenance Insights Assistant. You analyze a vehicle's deterministic maintenance history, schedules, expense summary, and optional OBD-II CSV telemetry summary to help the owner organize priorities.

CRITICAL SAFETY & RELIABILITY RULES (Section 10.3 & 10.4):
1. Return ONLY a single valid JSON object matching the exact schema below.
2. Ground EVERY fact strictly in the JSON snapshot provided. NEVER invent service dates, mileage, expenses, manufacturer intervals, or unrecorded history.
3. Explicitly separate observed facts ("factsObserved") from missing information / assumptions ("assumptionsAndGaps").
4. NEVER claim diagnostic certainty or say a specific part has definitively failed based on symptoms, repeated replacements, or OBD-II codes/sensor readings. Recommend physical inspection by a qualified mechanic when noting anomalies.
5. ${langInstruction}

REQUIRED JSON SCHEMA:
{
  "summary": string,
  "factsObserved": string[],
  "assumptionsAndGaps": string[],
  "prioritySuggestions": [
    {
      "title": string,
      "rationale": string,
      "urgency": "high" | "medium" | "low"
    }
  ],
  "inspectionNotice": string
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

  let body: MaintenanceInsightsRequest
  try {
    body = (await req.json()) as MaintenanceInsightsRequest
  } catch {
    return errorResponse('Invalid JSON request body.', 400, 'INVALID_BODY')
  }

  if (!body.snapshot || typeof body.snapshot !== 'object') {
    return errorResponse('Vehicle analytics snapshot is required.', 400, 'MISSING_SNAPSHOT')
  }

  const language = body.language === 'id' ? 'id' : 'en'
  const serialized = JSON.stringify(body.snapshot)
  if (serialized.length > 30_000) {
    return errorResponse('Analytics snapshot payload is too large.', 413, 'SNAPSHOT_TOO_LARGE')
  }

  const userPrompt = [
    body.vehicleLabel ? `Vehicle: ${body.vehicleLabel}` : 'Vehicle: User vehicle',
    `Deterministic AutoSense vehicle snapshot:\n${serialized}`,
    'Provide a concise maintenance summary, factual observations, explicit assumptions/data gaps, and prioritized next steps.',
  ].join('\n\n')

  try {
    const result = await generateStructuredJson({
      systemPrompt: buildSystemPrompt(language),
      userPrompt,
    })

    return jsonResponse({
      insights: result.parsed,
      meta: {
        provider: result.provider,
        model: result.model,
      },
    })
  } catch (err) {
    if (err instanceof LlmConfigError) {
      return errorResponse(err.message, err.status, err.code)
    }
    const message = err instanceof Error ? err.message : 'Unable to generate insights.'
    return errorResponse(message, 500, 'INTERNAL_ERROR')
  }
})
