import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AlertTriangle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/features/preferences/useLanguage'
import type { ObdImportSession, ObdSensorKey } from '@/types/domain'

interface ObdChartsPanelProps {
  session: ObdImportSession
}

interface SensorMeta {
  key: ObdSensorKey
  unit: string
}

const SENSOR_META: ReadonlyArray<SensorMeta> = [
  { key: 'rpm', unit: 'rpm' },
  { key: 'coolantTempC', unit: '°C' },
  { key: 'speedKmh', unit: 'km/h' },
  { key: 'intakeTempC', unit: '°C' },
  { key: 'mafGs', unit: 'g/s' },
  { key: 'stftPercent', unit: '%' },
  { key: 'ltftPercent', unit: '%' },
]

export function ObdChartsPanel({ session }: ObdChartsPanelProps) {
  const { t } = useLanguage()

  const sensorLabel = (key: ObdSensorKey): string => {
    switch (key) {
      case 'rpm':
        return t.insights.sensorRpm
      case 'coolantTempC':
        return t.insights.sensorCoolant
      case 'speedKmh':
        return t.insights.sensorSpeed
      case 'intakeTempC':
        return t.insights.sensorIntake
      case 'mafGs':
        return t.insights.sensorMaf
      case 'stftPercent':
        return t.insights.sensorStft
      case 'ltftPercent':
        return t.insights.sensorLtft
    }
  }

  const presentSensors = SENSOR_META.filter((s) => Boolean(session.summaryMetrics[s.key]))
  const hasRpmOrSpeed = Boolean(session.summaryMetrics.rpm || session.summaryMetrics.speedKmh)
  const hasTemps = Boolean(
    session.summaryMetrics.coolantTempC || session.summaryMetrics.intakeTempC,
  )
  const hasFuelOrMaf = Boolean(
    session.summaryMetrics.stftPercent ||
      session.summaryMetrics.ltftPercent ||
      session.summaryMetrics.mafGs,
  )

  return (
    <div className="space-y-6">
      {session.dtcCodes.length > 0 ? (
        <Card className="border-status-overdue-foreground/30 bg-status-overdue/30">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <AlertTriangle
                className="h-4 w-4 text-status-overdue-foreground"
                aria-hidden="true"
              />
              <CardTitle className="text-sm">{t.insights.dtcBannerTitle}</CardTitle>
            </div>
            <CardDescription>{t.insights.inspectionDisclaimer}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {session.dtcCodes.map((code) => (
              <Badge key={code} variant="overdue">
                {code}
              </Badge>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {presentSensors.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {presentSensors.map(({ key, unit }) => {
            const stat = session.summaryMetrics[key]
            if (!stat) return null
            return (
              <Card key={key}>
                <CardHeader className="pb-1.5">
                  <CardTitle className="text-xs font-medium text-muted-foreground">
                    {sensorLabel(key)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                  <p className="text-lg font-semibold text-foreground">
                    {stat.avg} <span className="text-xs font-normal text-muted-foreground">{unit}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t.insights.minLabel}: {stat.min} · {t.insights.maxLabel}: {stat.max} {unit}
                  </p>
                </CardContent>
              </Card>
            )
          })}
        </div>
      ) : null}

      {session.samples.length > 1 ? (
        <div className="grid gap-6">
          {hasRpmOrSpeed ? (
            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>{t.insights.rpmSpeedChartTitle}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={session.samples} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="timestampLabel"
                        tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        minTickGap={24}
                      />
                      {session.summaryMetrics.rpm ? (
                        <YAxis
                          yAxisId="rpm"
                          tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          width={48}
                        />
                      ) : null}
                      {session.summaryMetrics.speedKmh ? (
                        <YAxis
                          yAxisId="speed"
                          orientation="right"
                          tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          width={42}
                        />
                      ) : null}
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--popover)',
                          borderColor: 'var(--border)',
                          color: 'var(--popover-foreground)',
                          borderRadius: '0.5rem',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      {session.summaryMetrics.rpm ? (
                        <Line
                          yAxisId="rpm"
                          type="monotone"
                          dataKey="rpm"
                          name={`${t.insights.sensorRpm} (rpm)`}
                          stroke="var(--chart-1)"
                          strokeWidth={2}
                          dot={false}
                          isAnimationActive={false}
                        />
                      ) : null}
                      {session.summaryMetrics.speedKmh ? (
                        <Line
                          yAxisId="speed"
                          type="monotone"
                          dataKey="speedKmh"
                          name={`${t.insights.sensorSpeed} (km/h)`}
                          stroke="var(--chart-2)"
                          strokeWidth={2}
                          dot={false}
                          isAnimationActive={false}
                        />
                      ) : null}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {hasTemps ? (
            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>{t.insights.tempChartTitle}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={session.samples} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="timestampLabel"
                        tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        minTickGap={24}
                      />
                      <YAxis
                        tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={44}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--popover)',
                          borderColor: 'var(--border)',
                          color: 'var(--popover-foreground)',
                          borderRadius: '0.5rem',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      {session.summaryMetrics.coolantTempC ? (
                        <Line
                          type="monotone"
                          dataKey="coolantTempC"
                          name={`${t.insights.sensorCoolant} (°C)`}
                          stroke="var(--chart-4)"
                          strokeWidth={2}
                          dot={false}
                          isAnimationActive={false}
                        />
                      ) : null}
                      {session.summaryMetrics.intakeTempC ? (
                        <Line
                          type="monotone"
                          dataKey="intakeTempC"
                          name={`${t.insights.sensorIntake} (°C)`}
                          stroke="var(--chart-3)"
                          strokeWidth={2}
                          dot={false}
                          isAnimationActive={false}
                        />
                      ) : null}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {hasFuelOrMaf ? (
            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>{t.insights.fuelMafChartTitle}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={session.samples} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="timestampLabel"
                        tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        minTickGap={24}
                      />
                      <YAxis
                        yAxisId="trim"
                        tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={44}
                      />
                      {session.summaryMetrics.mafGs ? (
                        <YAxis
                          yAxisId="maf"
                          orientation="right"
                          tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          width={44}
                        />
                      ) : null}
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--popover)',
                          borderColor: 'var(--border)',
                          color: 'var(--popover-foreground)',
                          borderRadius: '0.5rem',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      {session.summaryMetrics.stftPercent ? (
                        <Line
                          yAxisId="trim"
                          type="monotone"
                          dataKey="stftPercent"
                          name={`${t.insights.sensorStft} (%)`}
                          stroke="var(--chart-5)"
                          strokeWidth={2}
                          dot={false}
                          isAnimationActive={false}
                        />
                      ) : null}
                      {session.summaryMetrics.ltftPercent ? (
                        <Line
                          yAxisId="trim"
                          type="monotone"
                          dataKey="ltftPercent"
                          name={`${t.insights.sensorLtft} (%)`}
                          stroke="var(--chart-6)"
                          strokeWidth={2}
                          dot={false}
                          isAnimationActive={false}
                        />
                      ) : null}
                      {session.summaryMetrics.mafGs ? (
                        <Line
                          yAxisId="maf"
                          type="monotone"
                          dataKey="mafGs"
                          name={`${t.insights.sensorMaf} (g/s)`}
                          stroke="var(--chart-2)"
                          strokeWidth={2}
                          dot={false}
                          isAnimationActive={false}
                        />
                      ) : null}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
