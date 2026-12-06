import { z } from 'zod'
import { mergeSafetyTriage } from '@/lib/diagnostics/safety'
import type { AiDiagnosticResult, SafetyTriageLevel } from '@/types/domain'

const DEFAULT_DISCLAIMER =
  'AI-assisted diagnostic triage cannot confirm a failed component from symptoms or OBD-II codes alone and never replaces a physical inspection by a qualified mechanic.'

function dedupeStrings(items: string[], maxItems: number): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of items) {
    const cleaned = item.trim()
    if (!cleaned) continue
    const key = cleaned.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(cleaned)
    if (result.length >= maxItems) break
  }
  return result
}

const rawHypothesisSchema = z.object({
  title: z.string().trim().min(1).max(160),
  likelihood: z.string().optional().default('low'),
  rationale: z.string().trim().min(1).max(600),
  supportingEvidence: z.array(z.string()).optional().default([]),
  uncertaintyNote: z.string().trim().optional().default(''),
})

const rawCheckSchema = z.object({
  step: z.string().trim().min(1).max(300),
  performer: z.string().optional().default('qualified_mechanic'),
  why: z.string().trim().optional().default(''),
})

const rawDiagnosticsSchema = z.object({
  safetyTriage: z.enum(['stop_driving_now', 'inspect_soon', 'monitor_and_plan']).optional(),
  safetyReason: z.string().trim().optional().default(''),
  summary: z.string().trim().min(1).max(1200),
  observedEvidence: z.array(z.string()).optional().default([]),
  possibleCauses: z.array(rawHypothesisSchema).optional().default([]),
  missingInformation: z.array(z.string()).optional().default([]),
  recommendedPhysicalChecks: z.array(rawCheckSchema).optional().default([]),
  disclaimer: z.string().trim().optional().default(''),
})

export function parseAiDiagnosticResult(
  raw: unknown,
  deterministicMinimumTriage: SafetyTriageLevel = 'monitor_and_plan',
): AiDiagnosticResult {
  const parsed = rawDiagnosticsSchema.parse(raw)

  const aiTriage: SafetyTriageLevel = parsed.safetyTriage ?? 'monitor_and_plan'
  const effectiveTriage = mergeSafetyTriage(deterministicMinimumTriage, aiTriage)

  const possibleCauses = parsed.possibleCauses.slice(0, 6).map((cause) => {
    // Strictly cap likelihood at 'moderate' — never allow 'certain' or 'high'
    const normalized = cause.likelihood.trim().toLowerCase()
    const likelihood: 'low' | 'moderate' =
      normalized === 'moderate' || normalized === 'medium' ? 'moderate' : 'low'

    return {
      title: cause.title,
      likelihood,
      rationale: cause.rationale,
      supportingEvidence: dedupeStrings(cause.supportingEvidence, 6),
      uncertaintyNote:
        cause.uncertaintyNote ||
        'Cannot be confirmed without direct physical testing and component measurement.',
    }
  })

  const recommendedPhysicalChecks = parsed.recommendedPhysicalChecks.slice(0, 8).map((check) => ({
    step: check.step,
    performer:
      check.performer.trim().toLowerCase() === 'owner_visual_only'
        ? ('owner_visual_only' as const)
        : ('qualified_mechanic' as const),
    why: check.why || 'Helps verify the underlying condition before replacing parts.',
  }))

  return {
    safetyTriage: effectiveTriage,
    safetyReason:
      parsed.safetyReason ||
      (effectiveTriage === 'stop_driving_now'
        ? 'A safety-critical indicator was detected. Avoid driving until inspected.'
        : effectiveTriage === 'inspect_soon'
          ? 'Symptoms or codes warrant prompt physical inspection.'
          : 'No immediate stop-driving trigger detected, but monitor closely and confirm during inspection.'),
    summary: parsed.summary,
    observedEvidence: dedupeStrings(parsed.observedEvidence, 10),
    possibleCauses,
    missingInformation: dedupeStrings(parsed.missingInformation, 10),
    recommendedPhysicalChecks,
    disclaimer: parsed.disclaimer || DEFAULT_DISCLAIMER,
  }
}
