import { Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { Wrench } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/features/preferences/useLanguage'
import { buildMaintenanceStatusSummary } from '@/lib/analytics'
import type { MaintenanceSummaryCounts } from '@/lib/maintenance-engine'
import type { MaintenanceStatus } from '@/types/domain'

const STATUS_CHART_COLORS: Record<MaintenanceStatus, string> = {
  overdue: 'var(--chart-status-overdue)',
  due: 'var(--chart-status-due)',
  due_soon: 'var(--chart-status-soon)',
  up_to_date: 'var(--chart-status-ok)',
  unknown: 'var(--chart-status-unknown)',
  inactive: 'var(--chart-status-inactive)',
}

interface MaintenanceStatusChartProps {
  counts: MaintenanceSummaryCounts
}

interface ChartDatum {
  status: MaintenanceStatus
  name: string
  value: number
  percent: number
  fill: string
}

interface StatusTooltipProps {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: ChartDatum }>
}

function StatusTooltip({ active, payload }: StatusTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const datum = payload[0]?.payload
  if (!datum) return null

  return (
    <div className="rounded-xl border border-border/70 bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-lg backdrop-blur-xs">
      <div className="flex items-center gap-2 font-medium">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: datum.fill }}
        />
        <span>{datum.name}</span>
      </div>
      <p className="mt-1 text-muted-foreground tabular-nums">
        {datum.value} ({datum.percent}%)
      </p>
    </div>
  )
}

export function MaintenanceStatusChart({ counts }: MaintenanceStatusChartProps) {
  const { t } = useLanguage()
  const summary = buildMaintenanceStatusSummary(counts)

  const chartData: ChartDatum[] = summary.slices.map((slice) => ({
    status: slice.status,
    name: t.status[slice.status],
    value: slice.count,
    percent: slice.percent,
    fill: STATUS_CHART_COLORS[slice.status],
  }))

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <CardTitle>{t.dashboard.statusChartTitle}</CardTitle>
        <CardDescription>{t.dashboard.statusChartDesc}</CardDescription>
      </CardHeader>
      <CardContent>
        {summary.totalSchedules === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center rounded-md border border-dashed border-border px-4 py-8 text-center">
            <Wrench className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden="true" />
            <p className="max-w-xs text-xs text-muted-foreground">
              {t.dashboard.statusChartEmpty}
            </p>
          </div>
        ) : (
          <div className="grid items-center gap-4 sm:grid-cols-2">
            <div className="relative h-48 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={76}
                    paddingAngle={chartData.length > 1 ? 2 : 0}
                    stroke="none"
                    isAnimationActive={false}
                  />
                  <Tooltip content={<StatusTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-semibold tracking-tight text-foreground tabular-nums">
                  {summary.upToDatePercent !== null
                    ? `${summary.upToDatePercent}%`
                    : summary.totalSchedules}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {summary.upToDatePercent !== null
                    ? t.dashboard.readinessLabel
                    : t.maintenance.schedulesTab}
                </span>
              </div>
            </div>

            <ul className="space-y-2 text-xs">
              {chartData.map((item) => (
                <li
                  key={item.status}
                  className="flex items-center justify-between gap-3 rounded-lg px-2 py-1 transition-colors duration-150 hover:bg-muted/50"
                >
                  <span className="flex items-center gap-2 text-foreground">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.fill }}
                    />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="shrink-0 font-medium text-muted-foreground tabular-nums">
                    {item.value} ({item.percent}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
