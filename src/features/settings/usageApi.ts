import { useQuery } from '@tanstack/react-query'
import type { Database } from '@/lib/database.types'
import { toError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type { AiFeatureName, AiUsageLog, PlanTier } from '@/types/domain'

type UsageRow = Database['public']['Tables']['ai_usage_logs']['Row']

export const PLAN_MONTHLY_AI_ALLOWANCE: Record<PlanTier, number> = {
  free: 30,
  pro: 300,
}

export interface MonthlyAiUsageSummary {
  totalThisMonth: number
  byFeature: Record<AiFeatureName, number>
  recentLogs: AiUsageLog[]
}

export async function listMonthlyAiUsage(): Promise<MonthlyAiUsageSummary> {
  const empty: MonthlyAiUsageSummary = {
    totalThisMonth: 0,
    byFeature: {
      smart_service_entry: 0,
      extract_receipt: 0,
      maintenance_insights: 0,
      vehicle_diagnostics: 0,
    },
    recentLogs: [],
  }
  if (!supabase) return empty

  const now = new Date()
  const monthStartIso = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()

  const { data, error } = await supabase
    .from('ai_usage_logs')
    .select('*')
    .gte('created_at', monthStartIso)
    .order('created_at', { ascending: false })
    .limit(500)

  if (error) {
    throw toError(error, 'Unable to load AI usage metrics.')
  }

  const rows = (data ?? []) as UsageRow[]
  for (const row of rows) {
    empty.totalThisMonth += 1
    empty.byFeature[row.feature] = (empty.byFeature[row.feature] ?? 0) + 1
  }

  empty.recentLogs = rows.slice(0, 10).map((row) => ({
    id: row.id,
    ownerId: row.owner_id,
    feature: row.feature,
    modelUsed: row.model_used,
    createdAt: row.created_at,
  }))

  return empty
}

export function useMonthlyAiUsage() {
  return useQuery({
    queryKey: ['ai_usage_logs', 'monthly'],
    queryFn: listMonthlyAiUsage,
  })
}
