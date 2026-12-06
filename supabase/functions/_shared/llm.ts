export interface LlmAttachment {
  mimeType: string
  base64Data: string
}

export interface LlmJsonRequest {
  systemPrompt: string
  userPrompt: string
  attachment?: LlmAttachment
  timeoutMs?: number
}

export interface LlmJsonResult {
  parsed: Record<string, unknown>
  provider: 'gemini' | 'openai'
  model: string
}

export class LlmConfigError extends Error {
  readonly code: string
  readonly status: number

  constructor(message: string, code: string, status: number) {
    super(message)
    this.code = code
    this.status = status
  }
}

function parseJsonPayload(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim()
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed

  try {
    const parsed = JSON.parse(candidate) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Root JSON value must be an object')
    }
    return parsed as Record<string, unknown>
  } catch {
    throw new LlmConfigError(
      'AI returned a malformed response. Please try again.',
      'AI_INVALID_JSON',
      502,
    )
  }
}

async function callGeminiJson(
  apiKey: string,
  model: string,
  req: LlmJsonRequest,
): Promise<LlmJsonResult> {
  const userParts: Array<Record<string, unknown>> = [{ text: req.userPrompt }]
  if (req.attachment) {
    userParts.push({
      inline_data: {
        mime_type: req.attachment.mimeType,
        data: req.attachment.base64Data,
      },
    })
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
  const controller = new AbortController()
  const timeoutHandle = setTimeout(() => controller.abort(), req.timeoutMs ?? 25_000)
  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: req.systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: userParts,
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new LlmConfigError(
        'AI request timed out before finishing. Please try again.',
        'AI_TIMEOUT',
        504,
      )
    }
    throw err
  } finally {
    clearTimeout(timeoutHandle)
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new LlmConfigError(
      `AI provider request failed (${response.status}). ${detail.slice(0, 180)}`.trim(),
      'AI_PROVIDER_ERROR',
      502,
    )
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string; thought?: boolean }>
      }
    }>
  }

  const text = data.candidates?.[0]?.content?.parts
    ?.filter((part) => !part.thought)
    .map((part) => part.text ?? '')
    .join('')
    .trim()

  if (!text) {
    throw new LlmConfigError(
      'AI provider returned an empty response. Please try again.',
      'AI_EMPTY_RESPONSE',
      502,
    )
  }

  return {
    parsed: parseJsonPayload(text),
    provider: 'gemini',
    model,
  }
}

async function callOpenAiCompatibleJson(
  apiKey: string,
  baseUrl: string,
  model: string,
  req: LlmJsonRequest,
): Promise<LlmJsonResult> {
  if (req.attachment && req.attachment.mimeType === 'application/pdf') {
    throw new LlmConfigError(
      'PDF receipt extraction requires GEMINI_API_KEY on the server, or upload a JPEG/PNG/WebP image of your receipt.',
      'PDF_NOT_SUPPORTED_BY_PROVIDER',
      422,
    )
  }

  const userContent: string | Array<Record<string, unknown>> = req.attachment
    ? [
        { type: 'text', text: req.userPrompt },
        {
          type: 'image_url',
          image_url: {
            url: `data:${req.attachment.mimeType};base64,${req.attachment.base64Data}`,
          },
        },
      ]
    : req.userPrompt

  const normalizedBase = baseUrl.replace(/\/+$/, '')
  const controller = new AbortController()
  const timeoutHandle = setTimeout(() => controller.abort(), req.timeoutMs ?? 25_000)
  let response: Response
  try {
    response = await fetch(`${normalizedBase}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: req.systemPrompt },
          { role: 'user', content: userContent },
        ],
      }),
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new LlmConfigError(
        'AI request timed out before finishing. Please try again.',
        'AI_TIMEOUT',
        504,
      )
    }
    throw err
  } finally {
    clearTimeout(timeoutHandle)
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new LlmConfigError(
      `AI provider request failed (${response.status}). ${detail.slice(0, 180)}`.trim(),
      'AI_PROVIDER_ERROR',
      502,
    )
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string
      }
    }>
  }

  const text = data.choices?.[0]?.message?.content?.trim()
  if (!text) {
    throw new LlmConfigError(
      'AI provider returned an empty response. Please try again.',
      'AI_EMPTY_RESPONSE',
      502,
    )
  }

  return {
    parsed: parseJsonPayload(text),
    provider: 'openai',
    model,
  }
}

export async function generateStructuredJson(
  req: LlmJsonRequest,
): Promise<LlmJsonResult> {
  const geminiKey = Deno.env.get('GEMINI_API_KEY')?.trim()
  const openaiKey = Deno.env.get('OPENAI_API_KEY')?.trim()
  const configuredModel = Deno.env.get('AI_MODEL')?.trim()

  if (geminiKey) {
    return callGeminiJson(geminiKey, configuredModel || 'gemini-3.5-flash-lite', req)
  }

  if (openaiKey) {
    const baseUrl = Deno.env.get('AI_BASE_URL')?.trim() || 'https://api.openai.com/v1'
    return callOpenAiCompatibleJson(
      openaiKey,
      baseUrl,
      configuredModel || 'gpt-4o-mini',
      req,
    )
  }

  throw new LlmConfigError(
    'AI service is not configured on the server yet. Set GEMINI_API_KEY or OPENAI_API_KEY in Supabase Edge Function secrets.',
    'AI_NOT_CONFIGURED',
    503,
  )
}
