import { useState, type ChangeEvent } from 'react'
import { Download, Upload } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { CreateObdSessionInput } from '@/features/obd/api'
import { useLanguage } from '@/features/preferences/useLanguage'
import { getErrorMessage } from '@/lib/errors'
import { getTodayIsoDate } from '@/lib/format'
import {
  generateSampleObdCsv,
  MAX_OBD_CSV_BYTES,
  parseObdCsv,
  type ParsedObdCsv,
} from '@/lib/obd/parser'
import type { ObdSensorKey } from '@/types/domain'

interface ObdImportDialogProps {
  open: boolean
  onClose: () => void
  onSave: (input: Omit<CreateObdSessionInput, 'vehicleId'>) => Promise<void>
}

function triggerSampleCsvDownload() {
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

function ObdImportForm({
  onClose,
  onSave,
}: Omit<ObdImportDialogProps, 'open'>) {
  const { t } = useLanguage()
  const [fileName, setFileName] = useState('')
  const [parsed, setParsed] = useState<ParsedObdCsv | null>(null)
  const [recordedAt, setRecordedAt] = useState(getTodayIsoDate())
  const [notes, setNotes] = useState('')
  const [parseError, setParseError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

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

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    setParseError(null)
    setSaveError(null)
    setParsed(null)
    setFileName('')

    if (!file) return
    if (file.size > MAX_OBD_CSV_BYTES) {
      setParseError('CSV file must be 10 MB or smaller.')
      return
    }

    try {
      const text = await file.text()
      const result = parseObdCsv(text)
      setParsed(result)
      setFileName(file.name.slice(0, 200))
      if (result.detectedDate) {
        setRecordedAt(result.detectedDate)
      }
    } catch (err) {
      setParseError(getErrorMessage(err, 'Unable to parse OBD-II CSV file.'))
    }
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!parsed || !fileName) return
    setSaveError(null)

    if (!/^\d{4}-\d{2}-\d{2}$/.test(recordedAt.trim())) {
      setSaveError('Please select a valid session date.')
      return
    }

    setIsSaving(true)
    try {
      await onSave({
        fileName,
        sourceApp: parsed.sourceApp,
        recordedAt: recordedAt.trim(),
        rowCount: parsed.rowCount,
        dtcCodes: parsed.dtcCodes,
        summaryMetrics: parsed.summaryMetrics,
        samples: parsed.samples,
        notes: notes.trim() || null,
      })
      onClose()
    } catch (err) {
      setSaveError(getErrorMessage(err, 'Unable to save OBD-II session.'))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
      {parseError ? <Alert variant="destructive">{parseError}</Alert> : null}
      {saveError ? <Alert variant="destructive">{saveError}</Alert> : null}

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="obd-csv-input">{t.insights.csvFileLabel}</Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={triggerSampleCsvDownload}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t.insights.downloadSampleBtn}
          </Button>
        </div>
        <Input
          id="obd-csv-input"
          type="file"
          accept=".csv,text/csv,text/plain"
          onChange={(event) => void handleFileChange(event)}
        />
      </div>

      {parsed ? (
        <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3 text-xs">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <span>
              <span className="text-muted-foreground">{t.insights.detectedApp} </span>
              <strong className="text-foreground">{parsed.sourceApp}</strong>
            </span>
            <span>
              <span className="text-muted-foreground">{t.insights.detectedRows} </span>
              <strong className="text-foreground">{parsed.rowCount}</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted-foreground">{t.insights.detectedSensors}</span>
            {parsed.detectedSensors.map((sensor) => (
              <Badge key={sensor} variant="secondary">
                {sensorLabel(sensor)}
              </Badge>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted-foreground">{t.insights.detectedDtcs}</span>
            {parsed.dtcCodes.length > 0 ? (
              parsed.dtcCodes.map((code) => (
                <Badge key={code} variant="overdue">
                  {code}
                </Badge>
              ))
            ) : (
              <span className="text-foreground">{t.insights.noneFound}</span>
            )}
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="obd-session-date">{t.insights.sessionDateLabel}</Label>
          <Input
            id="obd-session-date"
            type="date"
            value={recordedAt}
            onChange={(event) => setRecordedAt(event.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="obd-session-notes">{t.insights.sessionNotesLabel}</Label>
        <Textarea
          id="obd-session-notes"
          rows={2}
          placeholder={t.common.optional}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
          {t.common.cancel}
        </Button>
        <Button type="submit" disabled={!parsed || isSaving}>
          <Upload className="h-4 w-4" aria-hidden="true" />
          {isSaving ? t.common.saving : t.insights.saveSessionBtn}
        </Button>
      </div>
    </form>
  )
}

export function ObdImportDialog({ open, onClose, onSave }: ObdImportDialogProps) {
  const { t } = useLanguage()

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t.insights.obdDialogTitle}
      description={t.insights.obdDialogDesc}
      className="max-w-xl"
    >
      {open ? <ObdImportForm key="obd-import" onClose={onClose} onSave={onSave} /> : null}
    </Dialog>
  )
}
