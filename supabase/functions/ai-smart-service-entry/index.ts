import { requireAuthenticatedUser } from '../_shared/auth.ts'
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts'
import { generateStructuredJson, LlmConfigError } from '../_shared/llm.ts'

const MAINTENANCE_CATEGORIES = [
  'Fluids',
  'Filters',
  'Brakes',
  'Ignition',
  'Belts & Chains',
  'Tires & Wheels',
  'Battery & Electrical',
  'Suspension & Steering',
  'Inspection',
  'Other',
] as const

interface ScheduleHint {
  id: string
  itemName: string
  category?: string | null
}

interface SmartServiceEntryRequest {
  prompt?: string
  defaultCurrency?: string
  todayIso?: string
  language?: 'en' | 'id'
  schedules?: ScheduleHint[]
}

function buildSystemPrompt(): string {
  return `You are AutoSense Smart Service Entry, a strict structured data extractor for vehicle maintenance notes (in English or Bahasa Indonesia).

CRITICAL RULES:
1. Return ONLY a single valid JSON object matching the exact schema below.
2. NEVER invent, guess, or assume missing information.
   - If the user did NOT mention a service date (or an explicit relative date like "today", "yesterday", "hari ini", "kemarin"), set "serviceDate" to null.
   - If the user did NOT mention an odometer reading / mileage, set "odometerKm" to null.
   - If the user did NOT mention a cost / price, set "costAmount" to null.
   - If the user did NOT mention a workshop / mechanic / shop, set "workshopName" to null.
3. For "currencyCode": return a 3-letter ISO currency code (e.g. "IDR" for Rp / rupiah, "USD" for $, "SGD", "MYR", "EUR") ONLY when a currency or cost is mentioned; otherwise null.
4. For "category": choose ONLY one of these exact strings, or null if unclear:
   ${JSON.stringify(MAINTENANCE_CATEGORIES)}
5. For "title": write a concise, clear maintenance title (e.g. "Engine Oil & Oil Filter Change").
6. For "description": include specific brands, oil grades, parts, or work performed mentioned in the note (e.g. "Shell Helix HX6 10W-40 engine oil and oil filter replacement"), or null if none beyond title.
7. For "suggestedScheduleId": if the user's existing schedule list clearly matches the primary service performed, return that schedule's exact "id"; otherwise null.
8. Include a "warnings" array of short plain strings noting any ambiguities (e.g. multiple items bundled into one total cost, or unmentioned date/odometer).

REQUIRED JSON SCHEMA:
{
  "title": string,
  "category": string | null,
  "description": string | null,
  "workshopName": string | null,
  "serviceDate": "YYYY-MM-DD" | null,
  "odometerKm": integer | null,
  "costAmount": number | null,
  "currencyCode": string | null,
  "notes": string | null,
  "suggestedScheduleId": string | null,
  "warnings": string[]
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

  let body: SmartServiceEntryRequest
  try {
    body = (await req.json()) as SmartServiceEntryRequest
  } catch {
    return errorResponse('Invalid JSON request body.', 400, 'INVALID_BODY')
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  if (prompt.length < 3) {
    return errorResponse(
      'Please enter a short description of the maintenance performed.',
      400,
      'EMPTY_PROMPT',
    )
  }
  if (prompt.length > 2000) {
    return errorResponse(
      'Service description must be 2,000 characters or fewer.',
      400,
      'PROMPT_TOO_LONG',
    )
  }

  const schedules = Array.isArray(body.schedules)
    ? body.schedules
        .filter((s) => s && typeof s.id === 'string' && typeof s.itemName === 'string')
        .slice(0, 50)
    : []

  const todayIso =
    typeof body.todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.todayIso)
      ? body.todayIso
      : null

  const defaultCurrency =
    typeof body.defaultCurrency === 'string' && body.defaultCurrency.trim().length === 3
      ? body.defaultCurrency.trim().toUpperCase()
      : null

  const userPrompt = [
    `User service note:\n"""${prompt}"""`,
    todayIso
      ? `Reference today date (ONLY use if the user explicitly wrote a relative date like "today", "yesterday", "hari ini", or "kemarin"; NEVER use it if no date was mentioned): ${todayIso}`
      : 'No reference date provided.',
    defaultCurrency
      ? `User default currency (ONLY use if the user stated a numeric cost without a currency symbol/name): ${defaultCurrency}`
      : 'No default currency provided.',
    schedules.length > 0
      ? `Existing vehicle schedules (optional match): ${JSON.stringify(schedules)}`
      : 'Existing vehicle schedules: none.',
    body.language === 'id'
      ? 'Write any warnings in Bahasa Indonesia.'
      : 'Write any warnings in English.',
  ].join('\n\n')

  try {
    const result = await generateStructuredJson({
      systemPrompt: buildSystemPrompt(),
      userPrompt,
    })

    return jsonResponse({
      extraction: result.parsed,
      meta: {
        provider: result.provider,
        model: result.model,
      },
    })
  } catch (err) {
    if (err instanceof LlmConfigError) {
      return errorResponse(err.message, err.status, err.code)
    }
    const message = err instanceof Error ? err.message : 'AI extraction failed.'
    return errorResponse(message, 500, 'INTERNAL_ERROR')
  }
})
