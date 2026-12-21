import { Check, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/features/preferences/useLanguage'
import {
  PLAN_MONTHLY_AI_ALLOWANCE,
  useMonthlyAiUsage,
} from '@/features/settings/usageApi'
import type { PlanTier } from '@/types/domain'

interface PlanUsageCardProps {
  planTier: PlanTier
}

export function PlanUsageCard({ planTier }: PlanUsageCardProps) {
  const { t } = useLanguage()
  const { data: usage, isLoading } = useMonthlyAiUsage()

  const allowance = PLAN_MONTHLY_AI_ALLOWANCE[planTier]
  const total = usage?.totalThisMonth ?? 0
  const percent = Math.min(100, Math.round((total / allowance) * 100))

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            <CardTitle>{t.phase6.planUsageTitle}</CardTitle>
          </div>
          <CardDescription>{t.phase6.planUsageDesc}</CardDescription>
        </div>
        <Badge variant={planTier === 'pro' ? 'ok' : 'secondary'}>
          {planTier === 'pro' ? t.phase6.planPro : t.phase6.planFree}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">{t.phase6.monthlyAiUsageLabel}</span>
            <span className="text-muted-foreground tabular-nums">
              {isLoading ? '—' : `${total} / ${allowance}`} ({t.phase6.softPreviewLabel})
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${percent}%` }}
            />
          </div>
          {usage ? (
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-muted-foreground sm:grid-cols-4">
              <div className="rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2">
                <p className="truncate">{t.phase6.usageSmartEntry}</p>
                <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                  {usage.byFeature.smart_service_entry}
                </p>
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2">
                <p className="truncate">{t.phase6.usageReceipt}</p>
                <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                  {usage.byFeature.extract_receipt}
                </p>
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2">
                <p className="truncate">{t.phase6.usageInsights}</p>
                <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                  {usage.byFeature.maintenance_insights}
                </p>
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2">
                <p className="truncate">{t.phase6.usageDiagnostics}</p>
                <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                  {usage.byFeature.vehicle_diagnostics}
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t.phase6.tierFeatureCol}</th>
                <th className="px-3 py-2 font-medium">{t.phase6.planFree}</th>
                <th className="px-3 py-2 font-medium">{t.phase6.planPro}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr>
                <td className="px-3 py-2">{t.phase6.tierCoreTracking}</td>
                <td className="px-3 py-2">
                  <Check className="h-3.5 w-3.5 text-status-ok-foreground" />
                </td>
                <td className="px-3 py-2">
                  <Check className="h-3.5 w-3.5 text-status-ok-foreground" />
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2">{t.phase6.tierTemplatesDossier}</td>
                <td className="px-3 py-2">
                  <Check className="h-3.5 w-3.5 text-status-ok-foreground" />
                </td>
                <td className="px-3 py-2">
                  <Check className="h-3.5 w-3.5 text-status-ok-foreground" />
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2">{t.phase6.tierMonthlyAi}</td>
                <td className="px-3 py-2">30 / mo</td>
                <td className="px-3 py-2">300 / mo</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{t.phase6.billingFoundationNote}</p>
      </CardContent>
    </Card>
  )
}
