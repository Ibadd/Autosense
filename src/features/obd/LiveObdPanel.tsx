import { useEffect, useRef, useState } from 'react'
import {
  Bluetooth,
  Cpu,
  Play,
  Radio,
  Save,
  Square,
  Usb,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import type { CreateObdSessionInput } from '@/features/obd/api'
import { useLanguage } from '@/features/preferences/useLanguage'
import { getErrorMessage } from '@/lib/errors'
import { getTodayIsoDate } from '@/lib/format'
import {
  computeSummaryFromSamples,
  connectBluetoothElm327,
  connectSerialElm327,
  createSimulatorSample,
  decodeMode03Dtcs,
  detectLiveObdCapabilities,
  downsampleObdSamples,
  pollElm327Sample,
  type Elm327Connection,
  type SimulatorScenario,
} from '@/lib/obd/elm327'
import type { ObdSamplePoint } from '@/types/domain'

interface LiveObdPanelProps {
  onSaveSession: (input: Omit<CreateObdSessionInput, 'vehicleId'>) => Promise<void>
}

type ConnectionMode = 'idle' | 'ble' | 'serial' | 'simulator'

export function LiveObdPanel({ onSaveSession }: LiveObdPanelProps) {
  const { t } = useLanguage()
  const capabilities = detectLiveObdCapabilities()

  const [mode, setMode] = useState<ConnectionMode>('idle')
  const [deviceLabel, setDeviceLabel] = useState<string>('')
  const [scenario, setScenario] = useState<SimulatorScenario>('normal_drive')
  const [connecting, setConnecting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveNotice, setSaveNotice] = useState<string | null>(null)

  const [samples, setSamples] = useState<ObdSamplePoint[]>([])
  const [dtcCodes, setDtcCodes] = useState<string[]>([])

  const connRef = useRef<Elm327Connection | null>(null)
  const timerRef = useRef<number | null>(null)
  const pollingBusyRef = useRef(false)
  const stepRef = useRef(0)

  const stopLiveLoop = async () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    pollingBusyRef.current = false
    if (connRef.current) {
      const existing = connRef.current
      connRef.current = null
      await existing.disconnect()
    }
    setMode('idle')
  }

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current)
      }
      if (connRef.current) {
        void connRef.current.disconnect()
      }
    }
  }, [])

  const startHardwareConnection = async (kind: 'ble' | 'serial') => {
    setError(null)
    setSaveNotice(null)
    setConnecting(true)
    await stopLiveLoop()
    setSamples([])
    setDtcCodes([])
    stepRef.current = 0

    try {
      const conn =
        kind === 'ble' ? await connectBluetoothElm327() : await connectSerialElm327()
      connRef.current = conn
      setDeviceLabel(conn.deviceLabel)
      setMode(kind)

      // Initial Mode 03 DTC read
      try {
        const dtcRaw = await conn.sendCommand('03', 2000)
        setDtcCodes(decodeMode03Dtcs(dtcRaw))
      } catch {
        // Ignore if adapter does not answer Mode 03
      }

      const pollOnce = async () => {
        if (!connRef.current || pollingBusyRef.current) return
        pollingBusyRef.current = true
        try {
          stepRef.current += 1
          const point = await pollElm327Sample(connRef.current, stepRef.current)
          setSamples((prev) => [...prev.slice(-299), point])
        } catch (err) {
          setError(getErrorMessage(err, 'Lost connection to ELM327 adapter.'))
          await stopLiveLoop()
        } finally {
          pollingBusyRef.current = false
        }
      }

      void pollOnce()
      timerRef.current = window.setInterval(() => {
        void pollOnce()
      }, 2000)
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to connect to ELM327 adapter.'))
      setMode('idle')
    } finally {
      setConnecting(false)
    }
  }

  const startSimulator = async () => {
    setError(null)
    setSaveNotice(null)
    await stopLiveLoop()
    setSamples([])
    setDtcCodes([])
    stepRef.current = 0
    setDeviceLabel(
      scenario === 'warm_coolant_dtc_demo'
        ? t.phase6.simWarmScenario
        : t.phase6.simNormalScenario,
    )
    setMode('simulator')

    const tick = () => {
      stepRef.current += 1
      const next = createSimulatorSample(stepRef.current, scenario)
      setSamples((prev) => [...prev.slice(-299), next.sample])
      setDtcCodes(next.dtcCodes)
    }

    tick()
    timerRef.current = window.setInterval(tick, 1200)
  }

  const handleSave = async () => {
    if (samples.length === 0) return
    setError(null)
    setSaveNotice(null)
    setSaving(true)
    try {
      const compact = downsampleObdSamples(samples)
      const summaryMetrics = computeSummaryFromSamples(samples)
      const sourceApp =
        mode === 'ble'
          ? 'Live OBD-II (BLE ELM327)'
          : mode === 'serial'
            ? 'Live OBD-II (Serial ELM327)'
            : 'Live OBD-II (Simulator Demo)'

      const fileStamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
      await onSaveSession({
        fileName: `live-obd-${fileStamp}.json`,
        sourceApp,
        recordedAt: getTodayIsoDate(),
        rowCount: samples.length,
        dtcCodes,
        summaryMetrics,
        samples: compact,
        notes:
          mode === 'simulator'
            ? `Simulated demo capture (${deviceLabel}) — synthetic telemetry for testing only.`
            : `Live ELM327 capture from ${deviceLabel}.`,
      })
      setSaveNotice(t.phase6.liveSavedNotice)
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to save live OBD-II session.'))
    } finally {
      setSaving(false)
    }
  }

  const latest = samples[samples.length - 1] ?? null
  const isRunning = mode !== 'idle'

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>{t.phase6.liveObdTitle}</CardTitle>
            {isRunning ? (
              <Badge variant={mode === 'simulator' ? 'soon' : 'ok'}>
                <Radio className="mr-1 h-3 w-3 animate-pulse" aria-hidden="true" />
                {mode === 'simulator' ? t.phase6.liveSimBadge : t.phase6.liveConnectedBadge}
              </Badge>
            ) : null}
          </div>
          <CardDescription>{t.phase6.liveObdDesc}</CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isRunning ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void stopLiveLoop()}
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                {t.phase6.liveStopBtn}
              </Button>
              <Button
                size="sm"
                disabled={samples.length === 0 || saving}
                onClick={() => void handleSave()}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? t.common.saving : t.phase6.liveSaveBtn}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={!capabilities.webBluetooth || connecting}
                onClick={() => void startHardwareConnection('ble')}
              >
                <Bluetooth className="h-3.5 w-3.5" aria-hidden="true" />
                {t.phase6.connectBleBtn}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!capabilities.webSerial || connecting}
                onClick={() => void startHardwareConnection('serial')}
              >
                <Usb className="h-3.5 w-3.5" aria-hidden="true" />
                {t.phase6.connectSerialBtn}
              </Button>
            </>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {!capabilities.webBluetooth && !capabilities.webSerial ? (
          <Alert variant="warning">{t.phase6.liveBrowserWarning}</Alert>
        ) : null}

        {error ? <Alert variant="destructive">{error}</Alert> : null}
        {saveNotice ? <Alert variant="success">{saveNotice}</Alert> : null}

        {!isRunning ? (
          <div className="flex flex-col gap-2 rounded-md border border-dashed border-border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Cpu className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.phase6.liveSimHint}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                aria-label={t.phase6.simScenarioLabel}
                className="h-8 w-52 text-xs"
                value={scenario}
                onChange={(e) => setScenario(e.target.value as SimulatorScenario)}
              >
                <option value="normal_drive">{t.phase6.simNormalScenario}</option>
                <option value="warm_coolant_dtc_demo">{t.phase6.simWarmScenario}</option>
              </Select>
              <Button variant="secondary" size="sm" onClick={() => void startSimulator()}>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {t.phase6.startSimBtn}
              </Button>
            </div>
          </div>
        ) : null}

        {samples.length > 0 && latest ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {deviceLabel} · {samples.length} {t.phase6.samplesCaptured} · {latest.timestampLabel}
              </span>
              {!isRunning ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  onClick={() => void handleSave()}
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {saving ? t.common.saving : t.phase6.liveSaveBtn}
                </Button>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md border border-border bg-card p-3">
                <p className="text-xs text-muted-foreground">RPM</p>
                <p className="mt-1 text-xl font-semibold">
                  {latest.rpm !== null ? `${Math.round(latest.rpm)} rpm` : '—'}
                </p>
              </div>
              <div className="rounded-md border border-border bg-card p-3">
                <p className="text-xs text-muted-foreground">Coolant Temp</p>
                <p className="mt-1 text-xl font-semibold">
                  {latest.coolantTempC !== null ? `${latest.coolantTempC.toFixed(1)} °C` : '—'}
                </p>
              </div>
              <div className="rounded-md border border-border bg-card p-3">
                <p className="text-xs text-muted-foreground">Speed</p>
                <p className="mt-1 text-xl font-semibold">
                  {latest.speedKmh !== null ? `${Math.round(latest.speedKmh)} km/h` : '—'}
                </p>
              </div>
              <div className="rounded-md border border-border bg-card p-3">
                <p className="text-xs text-muted-foreground">Fuel Trim (STFT / LTFT)</p>
                <p className="mt-1 text-xl font-semibold">
                  {latest.stftPercent !== null || latest.ltftPercent !== null
                    ? `${latest.stftPercent?.toFixed(1) ?? '—'}% / ${latest.ltftPercent?.toFixed(1) ?? '—'}%`
                    : '—'}
                </p>
              </div>
            </div>

            {dtcCodes.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-status-overdue/30 px-3 py-2 text-xs">
                <span className="font-semibold text-foreground">{t.phase6.liveDtcsLabel}:</span>
                {dtcCodes.map((code) => (
                  <Badge key={code} variant="overdue">
                    {code}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
