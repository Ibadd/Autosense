import { z } from 'zod'

const stringListSchema = z
  .array(z.unknown())
  .optional()
  .transform((arr) =>
    (arr ?? [])
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim().slice(0, 320))
      .slice(0, 8),
  )

const prioritySuggestionSchema = z.object({
  title: z.string().trim().min(1).max(140),
  rationale: z.string().trim().min(1).max(320),
  urgency: z.enum(['high', 'medium', 'low']).catch('medium'),
})

export const aiMaintenanceInsightsSchema = z.object({
  summary: z.string().trim().min(1).max(600),
  factsObserved: stringListSchema,
  assumptionsAndGaps: stringListSchema,
  prioritySuggestions: z
    .array(prioritySuggestionSchema)
    .optional()
    .transform((items) => (items ?? []).slice(0, 6)),
  inspectionNotice: z
    .string()
    .trim()
    .max(320)
    .optional()
    .transform(
      (val) =>
        val && val.length > 0
          ? val
          : 'AI insights summarize your recorded data and never replace physical inspection by a qualified mechanic.',
    ),
})

export type AiMaintenanceInsights = z.output<typeof aiMaintenanceInsightsSchema>

export function parseAiMaintenanceInsights(raw: unknown): AiMaintenanceInsights {
  const result = aiMaintenanceInsightsSchema.safeParse(raw)
  if (!result.success) {
    throw new Error('AI returned an invalid maintenance insights payload.')
  }
  return result.data
}
