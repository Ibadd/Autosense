import type { MaintenanceSummaryCounts } from '@/lib/maintenance-engine'

export type HealthScoreTier = 'empty' | 'excellent' | 'good' | 'attention' | 'critical'

export interface VehicleHealthScoreResult {
  score: number
  hasSchedules: boolean
  tier: HealthScoreTier
  activeCount: number
  healthyCount: number
  attentionCount: number
  overdueCount: number
  upToDateRatio: number
}

/**
 * Deterministic 0-100 vehicle health score computed from evaluated schedule counts.
 * Weights: upToDate=100, dueSoon=75, unknown=50, due=35, overdue=0.
 */
export function calculateVehicleHealthScore(
  counts: Pick<
    MaintenanceSummaryCounts,
    'upToDate' | 'dueSoon' | 'due' | 'overdue' | 'unknown' | 'inactive'
  >,
): VehicleHealthScoreResult {
  const activeCount =
    counts.upToDate + counts.dueSoon + counts.due + counts.overdue + counts.unknown

  if (activeCount === 0) {
    return {
      score: 0,
      hasSchedules: false,
      tier: 'empty',
      activeCount: 0,
      healthyCount: 0,
      attentionCount: 0,
      overdueCount: 0,
      upToDateRatio: 0,
    }
  }

  const weightedSum =
    counts.upToDate * 100 +
    counts.dueSoon * 75 +
    counts.unknown * 50 +
    counts.due * 35

  const score = Math.max(0, Math.min(100, Math.round(weightedSum / activeCount)))
  const attentionCount = counts.overdue + counts.due + counts.dueSoon

  let tier: HealthScoreTier
  if (counts.overdue > 0 && score < 55) {
    tier = 'critical'
  } else if (score >= 85 && counts.overdue === 0) {
    tier = 'excellent'
  } else if (score >= 65) {
    tier = 'good'
  } else if (score >= 40) {
    tier = 'attention'
  } else {
    tier = 'critical'
  }

  return {
    score,
    hasSchedules: true,
    tier,
    activeCount,
    healthyCount: counts.upToDate,
    attentionCount,
    overdueCount: counts.overdue,
    upToDateRatio: counts.upToDate / activeCount,
  }
}
