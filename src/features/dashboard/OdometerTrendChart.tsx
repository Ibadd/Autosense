import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Gauge } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/features/preferences/useLanguage'
import { buildOdometerTrendSummary, type OdometerTrendPoint } from '@/lib/analytics'
import { formatCompactNumber, formatDate, formatOdometer, formatShortDate } from '@/lib/format'
import type { AppLanguage } from '@/lib/i18n/translations'
import type { OdometerReading } from '@/types/domain'

interface OdometerTrendChartProps {
  readings: OdometerReading[]
}

interface OdometerTooltipProps {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: OdometerTrendPoint }>
  language: AppLanguage
}

function OdometerTooltip({ active, payload, language }: OdometerTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0]?.payload
  if (!point) return null

  return (
    <div className="rounded-xl border border-border/70 bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-lg backdrop-blur-xs">
      <p className="font-medium tabular-nums">{formatDate(point.date, language)}</p>
      <p className="mt-0.5 font-semibold text-foreground tabular-nums">
        {formatOdometer(point.odometerKm, language)}
      </p>
    </div>
  )
}

export function OdometerTrendChart({ readings }: OdometerTrendChartProps) {
  const { language, t } = useLanguage()
  const trend = buildOdometerTrendSummary(readings)

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>{t.dashboard.odometerTrendTitle}</CardTitle>
            <CardDescription>{t.dashboard.odometerTrendDesc}</CardDescription>
          </div>
          {trend.totalDistanceTrackedKm !== null ? (
            <div className="flex flex-wrap gap-3 text-xs tabular-nums">
              <div>
                <span className="text-muted-foreground">
                  {t.dashboard.trackedDistanceLabel}:{' '}
                </span>
                <span className="font-medium text-foreground">
                  +{formatOdometer(trend.totalDistanceTrackedKm, language)}
                </span>
              </div>
              {trend.averageMonthlyKm !== null ? (
                <div>
                  <span className="text-muted-foreground">
                    {t.dashboard.estMonthlyKmLabel}:{' '}
                  </span>
                  <span className="font-medium text-foreground">
                    ~{formatOdometer(trend.averageMonthlyKm, language)}
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </CardHeader>
      <CardContent>
        {trend.points.length < 2 ? (
          <div className="flex min-h-48 flex-col items-center justify-center rounded-md border border-dashed border-border px-4 py-8 text-center">
            <Gauge className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden="true" />
            <p className="max-w-xs text-xs text-muted-foreground">
              {trend.points.length === 1
                ? t.dashboard.odometerSinglePoint
                : t.dashboard.odometerTrendEmpty}
            </p>
          </div>
        ) : (
          <div className="h-48 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={trend.points}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="autosenseOdometerFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="var(--chart-grid)"
                  strokeDasharray="3 3"
                  strokeOpacity={0.6}
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(value: string) => formatShortDate(value, language)}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tickFormatter={(value: number) => formatCompactNumber(value, language)}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip content={<OdometerTooltip language={language} />} />
                <Area
                  type="monotone"
                  dataKey="odometerKm"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  fill="url(#autosenseOdometerFill)"
                  dot={{ r: 3, fill: 'var(--chart-1)', strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
