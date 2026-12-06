import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  History,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
  Wrench,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  AiFeatureError,
  runAiVehicleDiagnostics,
  type AiExtractionMeta,
} from '@/features/ai/api'
import {
  useCreateDiagnosticSession,
  useDeleteDiagnosticSession,
  useDiagnosticSessions,
} from '@/features/diagnostics/hooks'
import { useLanguage } from '@/features/preferences/useLanguage'
import {
  evaluateDeterministicSafety,
  parseManualDtcCodes,
  SYMPTOM_TAG_IDS,
  type SymptomTagId,
} from '@/lib/diagnostics/safety'
import { getErrorMessage } from '@/lib/errors'
import { formatDate, formatVehicleTitle } from '@/lib/format'
import type { EvaluatedSchedule } from '@/lib/maintenance-engine'
import type {
  AiDiagnosticResult,
  DiagnosticSession,
  MaintenanceRecord,
  ObdImportSession,
  OdometerReading,
  SafetyTriageLevel,
  Vehicle,
} from '@/types/domain'

interface DiagnosticsWorkbenchProps {
  vehicle: Vehicle
  latestReading: OdometerReading | null
  evaluatedSchedules: EvaluatedSchedule[]
  records: MaintenanceRecord[]
  obdSessions: ObdImportSession[]
}

function triageBadgeVariant(level: SafetyTriageLevel): 'overdue' | 'soon' | 'secondary' {
  if (level === 'stop_driving_now') return 'overdue'
  if (level === 'inspect_soon') return 'soon'
  return 'secondary'
}

export function DiagnosticsWorkbench({
  vehicle,
  latestReading,
  evaluatedSchedules,
  records,
  obdSessions,
}: DiagnosticsWorkbenchProps) {
  const { language, t } = useLanguage()
  const { data: sessions = [] } = useDiagnosticSessions(vehicle.id)
  const createSession = useCreateDiagnosticSession(vehicle.id)
  const deleteSession = useDeleteDiagnosticSession(vehicle.id)

  const [symptoms, setSymptoms] = useState('')
  const [drivingContext, setDrivingContext] = useState('')
  const [selectedTags, setSelectedTags] = useState<SymptomTagId[]>([])
  const [linkedObdId, setLinkedObdId] = useState<string>('')
  const [manualDtcsText, setManualDtcsText] = useState('')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [setupHint, setSetupHint] = useState(false)
  const [activeResult, setActiveResult] = useState<{
    diagnosis: AiDiagnosticResult
    meta: AiExtractionMeta | null
    flags: ReturnType<typeof evaluateDeterministicSafety>['flags']
    dtcCodes: string[]
  } | null>(null)
  const [viewingSession, setViewingSession] = useState<DiagnosticSession | null>(null)

  const linkedObdSession = useMemo(
    () => obdSessions.find((s) => s.id === linkedObdId) ?? null,
    [obdSessions, linkedObdId],
  )

  const combinedDtcs = useMemo(() => {
    const manual = parseManualDtcCodes(manualDtcsText)
    return Array.from(new Set([...manual, ...(linkedObdSession?.dtcCodes ?? [])]))
  }, [manualDtcsText, linkedObdSession])

  const liveSafetyCheck = useMemo(
    () =>
      evaluateDeterministicSafety({
        symptoms,
        symptomTags: selectedTags,
        dtcCodes: combinedDtcs,
        obdSession: linkedObdSession,
      }),
    [symptoms, selectedTags, combinedDtcs, linkedObdSession],
  )

  const toggleTag = (tag: SymptomTagId) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    )
  }

  const triageLabel = (level: SafetyTriageLevel): string => {
    if (level === 'stop_driving_now') return t.phase6.triageStopDriving
    if (level === 'inspect_soon') return t.phase6.triageInspectSoon
    return t.phase6.triageMonitor
  }

  const handleAnalyze = async (event: React.FormEvent) => {
    event.preventDefault()
    if (loading) return

    const trimmed = symptoms.trim()
    if (trimmed.length < 5) {
      setError(t.phase6.diagSymptomsRequired)
      return
    }

    setError(null)
    setSetupHint(false)
    setLoading(true)
    setViewingSession(null)

    try {
      const snapshot = {
        vehicle: {
          make: vehicle.make,
          model: vehicle.model,
          modelYear: vehicle.modelYear,
          engine: vehicle.engine,
          transmission: vehicle.transmission,
          fuelType: vehicle.fuelType,
        },
        latestOdometerKm: latestReading?.odometerKm ?? null,
        overdueOrDueSchedules: evaluatedSchedules
          .filter((item) => item.status === 'overdue' || item.status === 'due')
          .slice(0, 8)
          .map((item) => ({
            itemName: item.schedule.itemName,
            status: item.status,
            remainingKm: item.mileage.remainingKm,
            remainingDays: item.time.remainingDays,
          })),
        recentRecords: records.slice(0, 8).map((rec) => ({
          date: rec.serviceDate,
          title: rec.title,
          category: rec.category,
          odometerKm: rec.odometerKm,
        })),
        linkedObdSummary: linkedObdSession
          ? {
              recordedAt: linkedObdSession.recordedAt,
              sourceApp: linkedObdSession.sourceApp,
              dtcCodes: linkedObdSession.dtcCodes,
              summaryMetrics: linkedObdSession.summaryMetrics,
            }
          : null,
        deterministicFlags: liveSafetyCheck.flags,
      }

      const response = await runAiVehicleDiagnostics({
        vehicleLabel: formatVehicleTitle(vehicle),
        language,
        symptoms: trimmed,
        symptomTags: selectedTags,
        drivingContext: drivingContext.trim() || null,
        dtcCodes: combinedDtcs,
        deterministicTriage: liveSafetyCheck.minimumTriage,
        snapshot,
      })

      setActiveResult({
        diagnosis: response.diagnosis,
        meta: response.meta,
        flags: liveSafetyCheck.flags,
        dtcCodes: combinedDtcs,
      })

      await createSession.mutateAsync({
        linkedObdSessionId: linkedObdSession?.id ?? null,
        symptoms: trimmed,
        symptomTags: selectedTags,
        drivingContext: drivingContext.trim() || null,
        safetyTriage: response.diagnosis.safetyTriage,
        dtcCodes: combinedDtcs,
        deterministicFlags: liveSafetyCheck.flags,
        aiResult: response.diagnosis,
        modelUsed: response.meta?.model ?? null,
      })
    } catch (err) {
      if (
        err instanceof AiFeatureError &&
        (err.code === 'AI_NOT_CONFIGURED' ||
          err.code === 'FUNCTION_NOT_DEPLOYED' ||
          err.code === 'FUNCTION_UNREACHABLE')
      ) {
        setSetupHint(true)
      }
      setError(getErrorMessage(err, 'Unable to run diagnostic triage.'))
    } finally {
      setLoading(false)
    }
  }

  const displayedDiagnosis = viewingSession?.aiResult ?? activeResult?.diagnosis ?? null
  const displayedFlags = viewingSession?.deterministicFlags ?? activeResult?.flags ?? []
  const displayedModel = viewingSession?.modelUsed ?? activeResult?.meta?.model ?? null

  return (
    <div className="space-y-6">
      <Alert variant="warning" className="flex items-start gap-2.5">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t.phase6.diagSafetyBanner}</span>
      </Alert>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Stethoscope className="h-4 w-4 text-primary" aria-hidden="true" />
            <CardTitle>{t.phase6.diagTitle}</CardTitle>
          </div>
          <CardDescription>{t.phase6.diagDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleAnalyze(e)} className="space-y-4">
            <div className="space-y-2">
              <Label>{t.phase6.diagIndicatorsLabel}</Label>
              <div className="flex flex-wrap gap-1.5">
                {SYMPTOM_TAG_IDS.map((tag) => {
                  const active = selectedTags.includes(tag)
                  const isCritical =
                    tag === 'flashing_cel' ||
                    tag === 'overheating' ||
                    tag === 'brake_issue' ||
                    tag === 'oil_pressure_light'
                  return (
                    <Button
                      key={tag}
                      type="button"
                      size="sm"
                      variant={active ? (isCritical ? 'destructive' : 'default') : 'outline'}
                      className="h-7 px-2.5 text-xs"
                      onClick={() => toggleTag(tag)}
                    >
                      {t.phase6.symptomTags[tag]}
                    </Button>
                  )
                })}
              </div>
            </div>

            {liveSafetyCheck.minimumTriage === 'stop_driving_now' ? (
              <Alert variant="destructive" role="alert" className="space-y-1">
                <p className="font-semibold">{t.phase6.triageStopDriving}</p>
                <ul className="list-disc pl-4 text-xs">
                  {liveSafetyCheck.flags
                    .filter((f) => f.severity === 'critical')
                    .map((flag) => (
                      <li key={flag.code}>
                        <span className="font-medium">{flag.title}:</span> {flag.detail}
                      </li>
                    ))}
                </ul>
              </Alert>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="diag-symptoms">{t.phase6.diagSymptomsLabel}</Label>
              <Textarea
                id="diag-symptoms"
                rows={3}
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder={t.phase6.diagSymptomsPlaceholder}
                disabled={loading}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="diag-context">{t.phase6.diagContextLabel}</Label>
                <Input
                  id="diag-context"
                  value={drivingContext}
                  onChange={(e) => setDrivingContext(e.target.value)}
                  placeholder={t.phase6.diagContextPlaceholder}
                  disabled={loading}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="diag-obd">{t.phase6.diagLinkObdLabel}</Label>
                <Select
                  id="diag-obd"
                  value={linkedObdId}
                  onChange={(e) => setLinkedObdId(e.target.value)}
                  disabled={loading}
                >
                  <option value="">{t.phase6.diagNoObdOption}</option>
                  {obdSessions.map((session) => (
                    <option key={session.id} value={session.id}>
                      {formatDate(session.recordedAt, language)} ·{' '}
                      {session.sourceApp ?? 'OBD'} ({session.dtcCodes.length} DTC)
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="diag-dtcs">{t.phase6.diagManualDtcLabel}</Label>
                <Input
                  id="diag-dtcs"
                  value={manualDtcsText}
                  onChange={(e) => setManualDtcsText(e.target.value)}
                  placeholder="P0171, P0300"
                  disabled={loading}
                />
              </div>
            </div>

            {error ? (
              <Alert variant="destructive" className="space-y-1.5">
                <p>{error}</p>
                {setupHint ? (
                  <p className="border-t border-destructive/20 pt-1.5 text-xs">
                    {t.ai.setupHintDesc}
                  </p>
                ) : null}
              </Alert>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">{t.phase6.diagPreCheckHint}</p>
              <Button type="submit" disabled={loading}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {loading ? t.phase6.diagRunningBtn : t.phase6.diagRunBtn}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {displayedDiagnosis ? (
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>{t.phase6.diagResultTitle}</CardTitle>
                <Badge variant={triageBadgeVariant(displayedDiagnosis.safetyTriage)}>
                  {triageLabel(displayedDiagnosis.safetyTriage)}
                </Badge>
                {displayedModel ? (
                  <Badge variant="outline">
                    {t.ai.badge} · {displayedModel}
                  </Badge>
                ) : null}
              </div>
              <CardDescription className="mt-1">{displayedDiagnosis.safetyReason}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 text-sm">
            {displayedFlags.length > 0 ? (
              <div className="rounded-md border border-border bg-status-overdue/20 p-3 text-xs">
                <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-foreground">
                  <AlertTriangle className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                  {t.phase6.diagDeterministicFlagsTitle}
                </p>
                <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                  {displayedFlags.map((flag) => (
                    <li key={flag.code}>
                      <span className="font-medium text-foreground">{flag.title}:</span>{' '}
                      {flag.detail}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <p className="leading-relaxed text-foreground">{displayedDiagnosis.summary}</p>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-md border border-border bg-muted/30 p-3">
                <p className="text-xs font-semibold text-foreground">
                  {t.phase6.diagEvidenceTitle}
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                  {displayedDiagnosis.observedEvidence.map((item, idx) => (
                    <li key={`${item}-${idx}`}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-md border border-border bg-muted/30 p-3">
                <p className="text-xs font-semibold text-foreground">
                  {t.phase6.diagMissingInfoTitle}
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                  {displayedDiagnosis.missingInformation.map((item, idx) => (
                    <li key={`${item}-${idx}`}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            {displayedDiagnosis.possibleCauses.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  {t.phase6.diagHypothesesTitle}
                </p>
                <div className="space-y-2.5">
                  {displayedDiagnosis.possibleCauses.map((cause, idx) => (
                    <div
                      key={`${cause.title}-${idx}`}
                      className="rounded-md border border-border p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{cause.title}</span>
                        <Badge variant={cause.likelihood === 'moderate' ? 'soon' : 'secondary'}>
                          {cause.likelihood === 'moderate'
                            ? t.phase6.likelihoodModerate
                            : t.phase6.likelihoodLow}
                        </Badge>
                      </div>
                      <p className="mt-1 text-muted-foreground">{cause.rationale}</p>
                      <p className="mt-1.5 text-[11px] italic text-muted-foreground">
                        {t.phase6.uncertaintyPrefix} {cause.uncertaintyNote}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {displayedDiagnosis.recommendedPhysicalChecks.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  {t.phase6.diagPhysicalChecksTitle}
                </p>
                <ul className="divide-y divide-border rounded-md border border-border text-xs">
                  {displayedDiagnosis.recommendedPhysicalChecks.map((check, idx) => (
                    <li
                      key={`${check.step}-${idx}`}
                      className="flex flex-col gap-1 p-3 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div>
                        <p className="font-medium text-foreground">{check.step}</p>
                        <p className="mt-0.5 text-muted-foreground">{check.why}</p>
                      </div>
                      <Badge
                        variant={
                          check.performer === 'owner_visual_only' ? 'outline' : 'secondary'
                        }
                        className="w-fit shrink-0"
                      >
                        <Wrench className="mr-1 h-3 w-3" aria-hidden="true" />
                        {check.performer === 'owner_visual_only'
                          ? t.phase6.performerOwner
                          : t.phase6.performerMechanic}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex items-start gap-2 rounded-md bg-status-soon px-3 py-2.5 text-xs text-status-soon-foreground">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{displayedDiagnosis.disclaimer}</span>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <CardTitle>{t.phase6.diagHistoryTitle}</CardTitle>
          </div>
          <CardDescription>{t.phase6.diagHistoryDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          {sessions.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t.phase6.diagHistoryEmpty}</p>
          ) : (
            <ul className="divide-y divide-border text-xs">
              {sessions.map((session) => (
                <li
                  key={session.id}
                  className="flex flex-col gap-2 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left hover:underline"
                    onClick={() => setViewingSession(session)}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">
                        {formatDate(session.createdAt.slice(0, 10), language)}
                      </span>
                      <Badge variant={triageBadgeVariant(session.safetyTriage)}>
                        {triageLabel(session.safetyTriage)}
                      </Badge>
                      {session.dtcCodes.length > 0 ? (
                        <Badge variant="outline">{session.dtcCodes.join(', ')}</Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-muted-foreground">{session.symptoms}</p>
                  </button>

                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    aria-label={t.common.delete}
                    onClick={() => {
                      if (viewingSession?.id === session.id) setViewingSession(null)
                      void deleteSession.mutateAsync(session.id)
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
