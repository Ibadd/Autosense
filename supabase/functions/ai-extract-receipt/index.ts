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

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
])

// 10 MB binary file is ~13.4 MB in base64
const MAX_BASE64_LENGTH = 14_500_000

interface ScheduleHint {
  id: string
  itemName: string
  category?: string | null
}

interface ReceiptExtractionRequest {
  mimeType?: string
  fileBase64?: string
  fileName?: string
  defaultCurrency?: string
  language?: 'en' | 'id'
  schedules?: ScheduleHint[]
}

function buildSystemPrompt(): string {
  return `You are AutoSense Receipt & Invoice Extractor. Extract structured vehicle maintenance data from the attached workshop receipt or invoice (in English, Bahasa Indonesia, or mixed).

CRITICAL RULES:
1. Return ONLY a single valid JSON object matching the exact schema below.
2. NEVER invent, guess, or fabricate fields that are missing or illegible on the receipt.
   - If the service date is not clearly printed, set "serviceDate" to null.
   - If vehicle odometer / KM is not printed, set "odometerKm" to null.
   - If workshop name is not visible, set "workshopName" to null.
   - If an individual item cost is not itemized, set that item's "costAmount" to null.
3. Extract each distinct maintenance item / replaced part / service line into "items".
   - Do not include pure tax/discount/subtotal lines as separate maintenance items (note tax or discount in "notes" if relevant).
   - If the receipt only shows a single combined service total, return 1 item with that description and total.
4. For each item's "category", choose ONLY one of these exact strings or null:
   ${JSON.stringify(MAINTENANCE_CATEGORIES)}
5. For "currencyCode": return a 3-letter ISO currency code (e.g. "IDR", "USD", "SGD", "MYR", "EUR") or null if unclear.
6. Include a "warnings" array noting any blurry text, missing fields, or discrepancies between itemized sum and receipt total.

REQUIRED JSON SCHEMA:
{
  "workshopName": string | null,
  "serviceDate": "YYYY-MM-DD" | null,
  "odometerKm": integer | null,
  "currencyCode": string | null,
  "totalCostAmount": number | null,
  "items": [
    {
      "title": string,
      "category": string | null,
      "description": string | null,
      "costAmount": number | null,
      "suggestedScheduleId": string | null
    }
  ],
  "notes": string | null,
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

  let body: ReceiptExtractionRequest
  try {
    body = (await req.json()) as ReceiptExtractionRequest
  } catch {
    return errorResponse('Invalid JSON request body.', 400, 'INVALID_BODY')
  }

  const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : ''
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return errorResponse(
      'Unsupported receipt file type. Use JPEG, PNG, WebP, or PDF.',
      400,
      'UNSUPPORTED_MIME_TYPE',
    )
  }

  const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64.trim() : ''
  if (!fileBase64) {
    return errorResponse('Receipt file content is required.', 400, 'EMPTY_FILE')
  }
  if (fileBase64.length > MAX_BASE64_LENGTH) {
    return errorResponse('Receipt file exceeds the 10 MB limit.', 413, 'FILE_TOO_LARGE')
  }

  const schedules = Array.isArray(body.schedules)
    ? body.schedules
        .filter((s) => s && typeof s.id === 'string' && typeof s.itemName === 'string')
        .slice(0, 50)
    : []

  const defaultCurrency =
    typeof body.defaultCurrency === 'string' && body.defaultCurrency.trim().length === 3
      ? body.defaultCurrency.trim().toUpperCase()
      : null

  const userPrompt = [
    'Extract vehicle maintenance details from the attached receipt or workshop invoice.',
    body.fileName ? `Filename: ${body.fileName}` : null,
    defaultCurrency
      ? `User default currency (ONLY use if prices appear on the receipt with no currency symbol): ${defaultCurrency}`
      : null,
    schedules.length > 0
      ? `Existing vehicle schedules (optional match per item): ${JSON.stringify(schedules)}`
      : null,
    body.language === 'id'
      ? 'Write any warnings in Bahasa Indonesia.'
      : 'Write any warnings in English.',
  ]
    .filter(Boolean)
    .join('\n\n')

  try {
    const result = await generateStructuredJson({
      systemPrompt: buildSystemPrompt(),
      userPrompt,
      attachment: {
        mimeType,
        base64Data: fileBase64,
      },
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
    const message = err instanceof Error ? err.message : 'Receipt extraction failed.'
    return errorResponse(message, 500, 'INTERNAL_ERROR')
  }
})
