import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  Activity,
  AlertCircle,
  Bell,
  CalendarPlus,
  Car,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Gauge,
  Receipt,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react'
import { Land } from '@/components/corbel/CorbelPrimitives'
import { EmptyState } from '@/components/layout/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import {
  AiFeatureError,
  fetchAiMaintenanceInsights,
  type AiExtractionMeta,
} from '@/features/ai/api'
import { DiagnosticsWorkbench } from '@/features/diagnostics/DiagnosticsWorkbench'
import {
  useMaintenanceRecords,
  useMaintenanceSchedules,
} from '@/features/maintenance/hooks'
import { StatusBadge } from '@/features/maintenance/StatusBadge'
import {
  useCreateObdSession,
  useDeleteObdSession,
  useObdSessions,
} from '@/features/obd/hooks'
import { LiveObdPanel } from '@/features/obd/LiveObdPanel'
import { ObdChartsPanel } from '@/features/obd/ObdChartsPanel'
import { ObdImportDialog } from '@/features/obd/ObdImportDialog'
import { useOdometerReadings } from '@/features/odometer/hooks'
import { getLatestOdometerReading } from '@/features/odometer/validation'
import { useLanguage } from '@/features/preferences/useLanguage'
import { useUserProfile } from '@/features/settings/hooks'
import { useActiveVehicle } from '@/features/vehicles/useActiveVehicle'
import type { AiMaintenanceInsights } from '@/lib/ai/insightsSchema'
import { getErrorMessage } from '@/lib/errors'
import { calculateMaintenanceExpenses } from '@/lib/expense-engine'
import {
  formatCurrency,
  formatDate,
  formatOdometer,
  formatVehicleTitle,
  getTodayIsoDate,
} from '@/lib/format'
import { buildVehicleInsightsReport } from '@/lib/insights'
import { evaluateVehicleSchedules } from '@/lib/maintenance-engine'
import { generateSampleObdCsv } from '@/lib/obd/parser'
import {
  buildMaintenanceCalendarIcs,
  buildMaintenanceReminders,
} from '@/lib/reminders'
import type { ObdImportSession } from '@/types/domain'

type InsightsTab = 'analytics' | 'obd' | 'diagnostics' | 'reminders'

function downloadSampleCsv() {
  const blob = new Blob([generateSampleObdCsv()], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'autosense-example-obd-log.csv'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function InsightsPage() {
  const { activeVehicle } = useActiveVehicle()
  const { data: profile } = useUserProfile()
  const { language, t } = useLanguage()
  const vehicleId = activeVehicle?.id ?? null

  const { data: schedules = [] } = useMaintenanceSchedules(vehicleId)
  const { data: records = [] } = useMaintenanceRecords(vehicleId)
  const { data: readings = [] } = useOdometerReadings(vehicleId)
  const {
    data: obdSessions = [],
    isLoading: obdLoading,
    error: obdError,
  } = useObdSessions(vehicleId)

  const createObdSession = useCreateObdSession(vehicleId ?? '')
  const deleteObdSession = useDeleteObdSession(vehicleId ?? '')

  const [tab, setTab] = useState<InsightsTab>('analytics')
  const [importOpen, setImportOpen] = useState(false)
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [deletingSession, setDeletingSession] = useState<ObdImportSession | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // On-demand AI Maintenance Insights state
  const [aiInsights, setAiInsights] = useState<AiMaintenanceInsights | null>(null)
  const [aiMeta, setAiMeta] = useState<AiExtractionMeta | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiSetupHint, setAiSetupHint] = useState(false)

  const defaultCurrency = profile?.defaultCurrency ?? 'USD'
  const latestReading = getLatestOdometerReading(readings)

  const evaluation = useMemo(
    () =>
      evaluateVehicleSchedules(schedules, records, latestReading?.odometerKm ?? null, {
        defaultDueSoonKm: profile?.defaultDueSoonKm,
        defaultDueSoonDays: profile?.defaultDueSoonDays,
      }),
    [schedules, records, latestReading, profile],
  )

  const expenseReport = useMemo(
    () => calculateMaintenanceExpenses(records, defaultCurrency),
    [records, defaultCurrency],
  )

  const insightsReport = useMemo(
    () =>
      buildVehicleInsightsReport({
        evaluatedSchedules: evaluation.items,
        records,
        readings,
        obdSessions,
        defaultCurrency,
      }),
    [evaluation.items, records, readings, obdSessions, defaultCurrency],
  )

  const reminders = useMemo(
    () => buildMaintenanceReminders(evaluation.items),
    [evaluation.items],
  )

  const activeSession = useMemo(() => {
    if (obdSessions.length === 0) return null
    if (selectedSessionId) {
      const found = obdSessions.find((s) => s.id === selectedSessionId)
      if (found) return found
    }
    return obdSessions[0]
  }, [obdSessions, selectedSessionId])

  if (!activeVehicle) {
    return (
      <div>
        <PageHeader title={t.insights.title} description={t.insights.desc} />
        <Land i={0} as="div">
          <EmptyState
            icon={<Car className="h-6 w-6" aria-hidden="true" />}
            title={t.insights.selectVehicleFirst}
            description={t.insights.selectVehicleDesc}
            action={
              <Link to="/garage">
                <Button>{t.common.openGarage}</Button>
              </Link>
            }
          />
        </Land>
      </div>
    )
  }

  const vehicleTitle = formatVehicleTitle(activeVehicle)
  const primaryCostPerKm = insightsReport.costPerKmByCurrency[0] ?? null
  const datedReminders = reminders.filter((r) => Boolean(r.nextDueDate))

  const handleGenerateAiInsights = async () => {
    setAiError(null)
    setAiSetupHint(false)
    setAiLoading(true)

    try {
      const snapshot = {
        vehicle: {
          make: activeVehicle.make,
          model: activeVehicle.model,
          modelYear: activeVehicle.modelYear,
          engine: activeVehicle.engine,
          transmission: activeVehicle.transmission,
        },
        latestOdometerKm: latestReading?.odometerKm ?? null,
        latestOdometerDate: latestReading?.readingDate ?? null,
        scheduleCounts: evaluation.counts,
        attentionSchedules: evaluation.items
          .filter((item) => item.status !== 'up_to_date' && item.status !== 'inactive')
          .slice(0, 12)
          .map((item) => ({
            itemName: item.schedule.itemName,
            status: item.status,
            remainingKm: item.mileage.remainingKm,
            remainingDays: item.time.remainingDays,
            missingDataReasons: item.missingDataReasons,
          })),
        expenseCurrencies: expenseReport.currencies.map((code) => ({
          currencyCode: code,
          totalAmount: expenseReport.byCurrency[code]?.totalAmount ?? 0,
          recordCount: expenseReport.byCurrency[code]?.recordCount ?? 0,
          topCategories: (expenseReport.byCurrency[code]?.categoryBreakdown ?? []).slice(0, 5),
        })),
        analytics: {
          totalRecords: insightsReport.totalRecords,
          receiptCoveragePercent: insightsReport.receiptCoveragePercent,
          averageDaysBetweenServices: insightsReport.averageDaysBetweenServices,
          trackedDistanceKm: insightsReport.trackedDistanceKm,
          costPerKmByCurrency: insightsReport.costPerKmByCurrency,
          repeatedReplacements: insightsReport.repeatedReplacements.slice(0, 6),
          recordsMissingOdometerCount: insightsReport.recordsMissingOdometerCount,
          recordsMissingCostCount: insightsReport.recordsMissingCostCount,
          obdObservations: insightsReport.obdObservations.slice(0, 8),
        },
      }

      const result = await fetchAiMaintenanceInsights({
        vehicleLabel: vehicleTitle,
        language,
        snapshot,
      })
      setAiInsights(result.insights)
      setAiMeta(result.meta)
    } catch (err) {
      if (
        err instanceof AiFeatureError &&
        (err.code === 'AI_NOT_CONFIGURED' ||
          err.code === 'FUNCTION_NOT_DEPLOYED' ||
          err.code === 'FUNCTION_UNREACHABLE')
      ) {
        setAiSetupHint(true)
      }
      setAiError(getErrorMessage(err, 'Unable to generate AI maintenance insights.'))
    } finally {
      setAiLoading(false)
    }
  }

  const handleDeleteObd = async () => {
    if (!deletingSession) return
    setDeleteError(null)
    try {
      await deleteObdSession.mutateAsync(deletingSession.id)
      if (selectedSessionId === deletingSession.id) {
        setSelectedSessionId(null)
      }
      setDeletingSession(null)
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Unable to delete OBD-II session.'))
    }
  }

  const handleExportIcs = () => {
    if (datedReminders.length === 0) return
    const ics = buildMaintenanceCalendarIcs(reminders, vehicleTitle)
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `autosense-reminders-${getTodayIsoDate()}.ics`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.insights.title}
        description={`${vehicleTitle} · ${t.insights.desc}`}
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Button
              variant="outline"
              className="w-full px-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
              onClick={() => {
                setTab('obd')
                setImportOpen(true)
              }}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {t.insights.importCsvBtn}
            </Button>
            <Button
              className="w-full px-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
              disabled={aiLoading}
              onClick={() => {
                setTab('analytics')
                void handleGenerateAiInsights()
              }}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {aiLoading ? t.insights.generatingAiBtn : t.insights.generateAiBtn}
            </Button>
          </div>
        }
      />

      <Land i={0} as="div" className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <Button
          variant={tab === 'analytics' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setTab('analytics')}
        >
          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          {t.insights.analyticsTab}
        </Button>
        <Button
          variant={tab === 'obd' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setTab('obd')}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
          {t.insights.obdTab} ({obdSessions.length})
        </Button>
        <Button
          variant={tab === 'diagnostics' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setTab('diagnostics')}
        >
          <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
          {t.phase6.diagTab}
        </Button>
        <Button
          variant={tab === 'reminders' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setTab('reminders')}
        >
          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          {t.insights.remindersTab} ({reminders.length})
        </Button>
      </Land>

      {tab === 'analytics' ? (
        <div className="space-y-6">
          <section
            aria-label="Advanced vehicle analytics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Land i={1} as="div" className="h-full">
              <Card className="h-full">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {t.insights.costPerKm}
                  </CardTitle>
                  <Receipt className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </CardHeader>
                <CardContent>
                  <div className="truncate text-2xl font-semibold tracking-tight">
                    {primaryCostPerKm
                      ? `${formatCurrency(primaryCostPerKm.costPerKm, primaryCostPerKm.currencyCode, language)}/km`
                      : '—'}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {primaryCostPerKm
                      ? `${t.insights.costPerKmHint} ${formatOdometer(primaryCostPerKm.trackedDistanceKm, language)}`
                      : t.insights.costPerKmMissing}
                  </p>
                </CardContent>
              </Card>
            </Land>

            <Land i={2} as="div" className="h-full">
              <Card className="h-full">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {t.insights.serviceCadence}
                  </CardTitle>
                  <Wrench className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-semibold tracking-tight">
                    {insightsReport.averageDaysBetweenServices !== null
                      ? `${insightsReport.averageDaysBetweenServices}d`
                      : '—'}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {insightsReport.averageDaysBetweenServices !== null
                      ? t.insights.daysBetween
                      : t.insights.cadenceMissing}
                  </p>
                </CardContent>
              </Card>
            </Land>

            <Land i={3} as="div" className="h-full">
              <Card className="h-full">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {t.insights.receiptCoverage}
                  </CardTitle>
                  <CheckCircle2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-semibold tracking-tight">
                    {insightsReport.receiptCoveragePercent !== null
                      ? `${insightsReport.receiptCoveragePercent}%`
                      : '—'}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {insightsReport.totalRecords} {t.insights.recordsWithReceipts}
                  </p>
                </CardContent>
              </Card>
            </Land>

            <Land i={4} as="div" className="h-full">
              <Card className="h-full">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {t.insights.trackedSpan}
                  </CardTitle>
                  <Gauge className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-semibold tracking-tight">
                    {insightsReport.trackedDistanceKm !== null
                      ? formatOdometer(insightsReport.trackedDistanceKm, language)
                      : '—'}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {insightsReport.averageMonthlyKm !== null
                      ? `${t.insights.estMonthly} ~${formatOdometer(insightsReport.averageMonthlyKm, language)}`
                      : t.dashboard.logReadingHint}
                  </p>
                </CardContent>
              </Card>
            </Land>
          </section>

          <Land i={5} as="div">
            <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>{t.insights.aiInsightsTitle}</CardTitle>
                  {aiMeta ? (
                    <Badge variant="outline">
                      {t.ai.badge} · {aiMeta.model}
                    </Badge>
                  ) : null}
                </div>
                <CardDescription>{t.insights.aiInsightsDesc}</CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={aiLoading}
                onClick={() => void handleGenerateAiInsights()}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {aiLoading ? t.insights.generatingAiBtn : t.insights.generateAiBtn}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {aiError ? (
                <Alert variant="destructive" className="space-y-1.5">
                  <p>{aiError}</p>
                  {aiSetupHint ? (
                    <p className="border-t border-destructive/20 pt-1.5 text-xs">
                      {t.ai.setupHintDesc}
                    </p>
                  ) : null}
                </Alert>
              ) : null}

              {!aiInsights ? (
                <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
                  {t.insights.aiEmptyHint}
                </p>
              ) : (
                <div className="space-y-4 text-sm">
                  <p className="leading-relaxed text-foreground">{aiInsights.summary}</p>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-md border border-border bg-muted/30 p-3">
                      <p className="text-xs font-semibold text-foreground">
                        {t.insights.factsTitle}
                      </p>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                        {aiInsights.factsObserved.map((fact) => (
                          <li key={fact}>{fact}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-md border border-border bg-muted/30 p-3">
                      <p className="text-xs font-semibold text-foreground">
                        {t.insights.assumptionsTitle}
                      </p>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                        {aiInsights.assumptionsAndGaps.map((gap) => (
                          <li key={gap}>{gap}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {aiInsights.prioritySuggestions.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-foreground">
                        {t.insights.prioritiesTitle}
                      </p>
                      <div className="divide-y divide-border rounded-md border border-border">
                        {aiInsights.prioritySuggestions.map((item) => (
                          <div
                            key={`${item.title}-${item.urgency}`}
                            className="flex flex-col gap-1 p-3 sm:flex-row sm:items-start sm:justify-between"
                          >
                            <div>
                              <p className="text-xs font-medium text-foreground">{item.title}</p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {item.rationale}
                              </p>
                            </div>
                            <Badge
                              variant={
                                item.urgency === 'high'
                                  ? 'overdue'
                                  : item.urgency === 'medium'
                                    ? 'soon'
                                    : 'secondary'
                              }
                            >
                              {item.urgency === 'high'
                                ? t.insights.urgencyHigh
                                : item.urgency === 'medium'
                                  ? t.insights.urgencyMedium
                                  : t.insights.urgencyLow}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="flex items-start gap-2 rounded-md bg-status-soon px-3 py-2 text-xs text-status-soon-foreground">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{aiInsights.inspectionNotice}</span>
                  </div>
                </div>
              )}
            </CardContent>
            </Card>
          </Land>

          <div className="grid gap-6 lg:grid-cols-2">
            <Land i={6} as="div" className="min-w-0">
              <Card>
              <CardHeader>
                <CardTitle>{t.insights.patternsTitle}</CardTitle>
                <CardDescription>{t.insights.patternsDesc}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div>
                  <p className="font-semibold text-foreground">{t.insights.repeatedTitle}</p>
                  {insightsReport.repeatedReplacements.length === 0 ? (
                    <p className="mt-1 text-muted-foreground">{t.insights.noRepeated}</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {insightsReport.repeatedReplacements.map((pattern) => (
                        <li
                          key={pattern.key}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
                        >
                          <span className="font-medium text-foreground">{pattern.label}</span>
                          <Badge variant="soon">
                            {pattern.countIn12Months} {t.insights.timesInYear}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="border-t border-border pt-3">
                  <p className="font-semibold text-foreground">{t.insights.gapsTitle}</p>
                  {insightsReport.unknownSchedules.length === 0 &&
                  insightsReport.recordsMissingOdometerCount === 0 &&
                  insightsReport.recordsMissingCostCount === 0 ? (
                    <p className="mt-1 text-muted-foreground">{t.insights.noGaps}</p>
                  ) : (
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted-foreground">
                      {insightsReport.unknownSchedules.length > 0 ? (
                        <li>
                          {insightsReport.unknownSchedules.length}{' '}
                          {t.insights.unknownSchedulesGap}
                        </li>
                      ) : null}
                      {insightsReport.recordsMissingOdometerCount > 0 ? (
                        <li>
                          {insightsReport.recordsMissingOdometerCount} {t.insights.missingOdoGap}
                        </li>
                      ) : null}
                      {insightsReport.recordsMissingCostCount > 0 ? (
                        <li>
                          {insightsReport.recordsMissingCostCount} {t.insights.missingCostGap}
                        </li>
                      ) : null}
                    </ul>
                  )}
                </div>

                <div className="border-t border-border pt-3">
                  <p className="font-semibold text-foreground">{t.insights.obdObsTitle}</p>
                  {insightsReport.obdObservations.length === 0 ? (
                    <p className="mt-1 text-muted-foreground">{t.insights.noObdObs}</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      <ul className="space-y-1.5">
                        {insightsReport.obdObservations.map((obs, idx) => (
                          <li
                            key={`${obs.sessionId}-${obs.kind}-${idx}`}
                            className="rounded-md border border-border px-3 py-2 text-muted-foreground"
                          >
                            <span className="font-medium text-foreground">
                              {formatDate(obs.recordedAt, language)}:
                            </span>{' '}
                            {obs.kind === 'dtc'
                              ? `${t.insights.dtcFound} ${obs.detail}`
                              : obs.kind === 'coolant_high'
                                ? `${t.insights.coolantHighFound} ${obs.detail}`
                                : `${t.insights.fuelTrimFound} ${obs.detail}`}
                          </li>
                        ))}
                      </ul>
                      <p className="text-[11px] text-muted-foreground italic">
                        {t.insights.inspectionDisclaimer}
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
              </Card>
            </Land>

            <Land i={7} as="div" className="min-w-0">
              <Card>
              <CardHeader>
                <CardTitle>{t.insights.workshopsTitle}</CardTitle>
                <CardDescription>{t.insights.workshopsDesc}</CardDescription>
              </CardHeader>
              <CardContent>
                {insightsReport.workshops.length === 0 ? (
                  <p className="py-6 text-xs text-muted-foreground">{t.insights.noWorkshops}</p>
                ) : (
                  <ul className="divide-y divide-border text-sm">
                    {insightsReport.workshops.map((w) => {
                      const currencyEntries = Object.entries(w.totalsByCurrency)
                      return (
                        <li
                          key={w.workshopName}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                        >
                          <div>
                            <p className="font-medium text-foreground">{w.workshopName}</p>
                            <p className="text-xs text-muted-foreground">
                              {w.visitCount}{' '}
                              {w.visitCount === 1
                                ? t.insights.visitsSingular
                                : t.insights.visitsPlural}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {currencyEntries.map(([code, total]) => (
                              <Badge key={code} variant="secondary">
                                {formatCurrency(total, code, language)}
                              </Badge>
                            ))}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </CardContent>
              </Card>
            </Land>
          </div>
        </div>
      ) : tab === 'obd' ? (
        <div className="space-y-6">
          <Land i={1} as="div">
            <LiveObdPanel
              onSaveSession={async (input) => {
                const created = await createObdSession.mutateAsync(input)
                setSelectedSessionId(created.id)
              }}
            />
          </Land>

          {obdError || deleteError ? (
            <Alert variant="destructive">
              {deleteError ?? getErrorMessage(obdError, 'Unable to load OBD-II sessions.')}
            </Alert>
          ) : null}

          {obdLoading ? (
            <Card className="h-48 animate-pulse bg-muted/40" />
          ) : obdSessions.length === 0 ? (
            <Land i={2} as="div">
              <EmptyState
                icon={<FileSpreadsheet className="h-6 w-6" aria-hidden="true" />}
                title={t.insights.obdEmptyTitle}
                description={t.insights.obdEmptyDesc}
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button variant="outline" onClick={downloadSampleCsv}>
                      <Download className="h-4 w-4" aria-hidden="true" />
                      {t.insights.downloadSampleBtn}
                    </Button>
                    <Button onClick={() => setImportOpen(true)}>
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      {t.insights.importCsvBtn}
                    </Button>
                  </div>
                }
              />
            </Land>
          ) : (
            <>
              <Land i={2} as="div">
                <Card>
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>{t.insights.sessionsListTitle}</CardTitle>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="ghost" size="sm" onClick={downloadSampleCsv}>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.insights.downloadSampleBtn}
                    </Button>
                    <Button size="sm" onClick={() => setImportOpen(true)}>
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.insights.importCsvBtn}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {obdSessions.map((session) => {
                      const isSelected = activeSession?.id === session.id
                      return (
                        <div
                          key={session.id}
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-card p-1"
                        >
                          <Button
                            size="sm"
                            variant={isSelected ? 'default' : 'ghost'}
                            onClick={() => setSelectedSessionId(session.id)}
                          >
                            <span>{formatDate(session.recordedAt, language)}</span>
                            <span className="text-xs opacity-75">
                              · {session.sourceApp ?? 'CSV'} ({session.rowCount})
                            </span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            aria-label={`${t.common.delete} ${session.fileName}`}
                            onClick={() => setDeletingSession(session)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      )
                    })}
                  </div>
                  {activeSession?.notes ? (
                    <p className="mt-3 text-xs text-muted-foreground">{activeSession.notes}</p>
                  ) : null}
                </CardContent>
                </Card>
              </Land>

              {activeSession ? (
                <Land i={3} as="div">
                  <ObdChartsPanel session={activeSession} />
                </Land>
              ) : null}
            </>
          )}
        </div>
      ) : tab === 'diagnostics' ? (
        <Land i={1} as="div">
          <DiagnosticsWorkbench
            vehicle={activeVehicle}
            latestReading={latestReading}
            evaluatedSchedules={evaluation.items}
            records={records}
            obdSessions={obdSessions}
          />
        </Land>
      ) : (
        <Land i={1} as="div" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>{t.insights.remindersHeaderTitle}</CardTitle>
                <CardDescription>{t.insights.remindersHeaderDesc}</CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={datedReminders.length === 0}
                  onClick={handleExportIcs}
                >
                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.insights.exportCalendarBtn}
                </Button>
                <Link to="/settings">
                  <Button variant="ghost" size="sm">
                    {t.insights.reminderSettingsBtn}
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {reminders.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-border px-4 py-8 text-center">
                  <CheckCircle2 className="mb-2 h-6 w-6 text-status-ok-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">
                    {t.insights.noRemindersTitle}
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    {t.insights.noRemindersDesc}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {reminders.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">{item.itemName}</span>
                          <StatusBadge status={item.status} />
                          {item.category ? <Badge variant="secondary">{item.category}</Badge> : null}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {item.nextDueOdometerKm !== null
                            ? `${t.dashboard.mileageDue} ${formatOdometer(item.nextDueOdometerKm, language)}`
                            : null}
                          {item.nextDueOdometerKm !== null && item.nextDueDate ? ' · ' : null}
                          {item.nextDueDate
                            ? `${t.dashboard.dateDue} ${formatDate(item.nextDueDate, language)}`
                            : null}
                        </p>
                      </div>
                      <Link to="/maintenance">
                        <Button variant="outline" size="sm">
                          {t.insights.goToMaintenanceBtn}
                        </Button>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {reminders.length > 0 && datedReminders.length === 0 ? (
                <p className="mt-3 text-xs text-muted-foreground">
                  {t.insights.noDatedRemindersHint}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </Land>
      )}

      <ObdImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onSave={async (input) => {
          const created = await createObdSession.mutateAsync(input)
          setSelectedSessionId(created.id)
        }}
      />

      <Dialog
        open={Boolean(deletingSession)}
        onClose={() => setDeletingSession(null)}
        title={t.insights.deleteSessionTitle}
        description={deletingSession?.fileName}
      >
        <p className="text-sm text-muted-foreground">{t.insights.deleteSessionBody}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDeletingSession(null)}>
            {t.common.cancel}
          </Button>
          <Button
            variant="destructive"
            disabled={deleteObdSession.isPending}
            onClick={() => void handleDeleteObd()}
          >
            {deleteObdSession.isPending ? t.common.deleting : t.insights.deleteSessionBtn}
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
