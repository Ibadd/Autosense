import { useState, type ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, ArrowLeft, CheckCircle2, Sparkles } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  AiFeatureError,
  extractSmartServiceEntry,
  type AiExtractionMeta,
} from '@/features/ai/api'
import { MAINTENANCE_CATEGORIES } from '@/features/maintenance/constants'
import {
  maintenanceRecordSchema,
  validateReceiptFile,
  type MaintenanceRecordFormInput,
  type MaintenanceRecordFormValues,
} from '@/features/maintenance/schemas'
import { validateOdometerChronology } from '@/features/odometer/validation'
import { useLanguage } from '@/features/preferences/useLanguage'
import {
  buildRecordDraftFromExtraction,
  type MissingAiField,
  type SmartServiceExtraction,
} from '@/lib/ai/schemas'
import { getErrorMessage } from '@/lib/errors'
import type { MaintenanceSchedule, OdometerReading } from '@/types/domain'

interface SmartServiceEntryDialogProps {
  open: boolean
  onClose: () => void
  schedules: MaintenanceSchedule[]
  existingReadings: OdometerReading[]
  defaultCurrency?: string
  onConfirmSave: (payload: {
    values: MaintenanceRecordFormValues
    receiptFile: File | null
    removeExistingReceipt: boolean
  }) => Promise<void>
}

function SmartEntryConfirmationForm({
  extraction,
  meta,
  schedules,
  existingReadings,
  defaultCurrency,
  onBack,
  onClose,
  onConfirmSave,
}: {
  extraction: SmartServiceExtraction
  meta: AiExtractionMeta | null
  schedules: MaintenanceSchedule[]
  existingReadings: OdometerReading[]
  defaultCurrency: string
  onBack: () => void
  onClose: () => void
  onConfirmSave: SmartServiceEntryDialogProps['onConfirmSave']
}) {
  const { t } = useLanguage()
  const [serverError, setServerError] = useState<string | null>(null)
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptError, setReceiptError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<MaintenanceRecordFormInput, unknown, MaintenanceRecordFormValues>({
    resolver: zodResolver(maintenanceRecordSchema),
    defaultValues: buildRecordDraftFromExtraction(extraction, defaultCurrency),
  })

  const formatMissingField = (field: MissingAiField): string => {
    switch (field) {
      case 'serviceDate':
        return t.ai.fieldServiceDate
      case 'odometerKm':
        return t.ai.fieldOdometerKm
      case 'costAmount':
        return t.ai.fieldCostAmount
      case 'workshopName':
        return t.ai.fieldWorkshopName
    }
  }

  const handleScheduleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextId = event.target.value
    setValue('maintenanceScheduleId', nextId)
    const matched = schedules.find((item) => item.id === nextId)
    if (matched) {
      if (!getValues('title')?.trim()) {
        setValue('title', matched.itemName)
      }
      if (!getValues('category')?.trim() && matched.category) {
        setValue('category', matched.category)
      }
    }
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null
    setReceiptError(null)
    if (!selected) {
      setReceiptFile(null)
      return
    }
    const validationError = validateReceiptFile(selected)
    if (validationError) {
      setReceiptError(validationError)
      setReceiptFile(null)
      return
    }
    setReceiptFile(selected)
  }

  const handleConfirm = async (values: MaintenanceRecordFormValues) => {
    setServerError(null)
    if (receiptError) return

    if (values.syncOdometer && values.odometerKm !== null) {
      const check = validateOdometerChronology(
        { readingDate: values.serviceDate, odometerKm: values.odometerKm },
        existingReadings,
      )
      if (!check.valid) {
        setServerError(check.reason ?? 'Odometer reading conflicts with history.')
        return
      }
    }

    try {
      await onConfirmSave({
        values,
        receiptFile,
        removeExistingReceipt: false,
      })
      onClose()
    } catch (err) {
      setServerError(getErrorMessage(err, 'Unable to save service record.'))
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-border bg-muted/40 p-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-medium text-foreground">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.ai.reviewBannerTitle}</span>
          </div>
          {meta ? (
            <Badge variant="outline">
              {t.ai.badge} · {meta.model}
            </Badge>
          ) : (
            <Badge variant="outline">{t.ai.badge}</Badge>
          )}
        </div>
        <p className="mt-1 text-muted-foreground">{t.ai.reviewBannerDesc}</p>

        {extraction.missingFields.length > 0 ? (
          <div className="mt-2.5 flex items-start gap-2 rounded-md bg-status-soon px-2.5 py-2 text-status-soon-foreground">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {t.ai.missingFieldsPrefix}{' '}
              <strong>
                {extraction.missingFields.map(formatMissingField).join(', ')}
              </strong>
            </span>
          </div>
        ) : null}

        {extraction.warnings.length > 0 ? (
          <div className="mt-2 space-y-1 text-muted-foreground">
            <p className="font-medium text-foreground">{t.ai.warningsTitle}:</p>
            <ul className="list-disc space-y-0.5 pl-4">
              {extraction.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {serverError ? <Alert variant="destructive">{serverError}</Alert> : null}

      <form onSubmit={handleSubmit(handleConfirm)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ai-rec-date">{t.maintenance.serviceDateLabel}</Label>
            <Input id="ai-rec-date" type="date" {...register('serviceDate')} />
            {errors.serviceDate ? (
              <p className="text-xs text-destructive">{errors.serviceDate.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-rec-odometer">{t.maintenance.serviceOdoLabel}</Label>
            <Input
              id="ai-rec-odometer"
              inputMode="numeric"
              placeholder={t.common.optional}
              {...register('odometerKm')}
            />
            {errors.odometerKm ? (
              <p className="text-xs text-destructive">{errors.odometerKm.message}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ai-rec-schedule">{t.maintenance.linkedScheduleLabel}</Label>
          <Select
            id="ai-rec-schedule"
            {...register('maintenanceScheduleId')}
            onChange={handleScheduleChange}
          >
            <option value="">{t.maintenance.linkedScheduleNone}</option>
            {schedules.map((sched) => (
              <option key={sched.id} value={sched.id}>
                {sched.itemName}
                {sched.isActive ? '' : ` (${t.common.inactive})`}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ai-rec-title">{t.maintenance.recordTitleLabel}</Label>
            <Input id="ai-rec-title" {...register('title')} />
            {errors.title ? (
              <p className="text-xs text-destructive">{errors.title.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-rec-category">{t.maintenance.categoryLabel}</Label>
            <Select id="ai-rec-category" {...register('category')}>
              <option value="">{t.common.uncategorized}</option>
              {MAINTENANCE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="ai-rec-cost">{t.maintenance.recordCostLabel}</Label>
            <Input
              id="ai-rec-cost"
              inputMode="decimal"
              placeholder={t.common.optional}
              {...register('costAmount')}
            />
            {errors.costAmount ? (
              <p className="text-xs text-destructive">{errors.costAmount.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-rec-currency">{t.maintenance.currencyLabel}</Label>
            <Input id="ai-rec-currency" placeholder="USD / IDR" {...register('currencyCode')} />
            {errors.currencyCode ? (
              <p className="text-xs text-destructive">{errors.currencyCode.message}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ai-rec-workshop">{t.maintenance.workshopLabel}</Label>
          <Input
            id="ai-rec-workshop"
            placeholder={t.common.optional}
            {...register('workshopName')}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ai-rec-description">{t.maintenance.descriptionLabel}</Label>
          <Textarea
            id="ai-rec-description"
            placeholder={t.common.optional}
            {...register('description')}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ai-rec-notes">{t.maintenance.additionalNotesLabel}</Label>
          <Textarea id="ai-rec-notes" placeholder={t.common.optional} {...register('notes')} />
        </div>

        <div className="space-y-1.5 border-t border-border pt-3">
          <Label htmlFor="ai-rec-receipt">{t.maintenance.receiptLabel}</Label>
          <Input
            id="ai-rec-receipt"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={handleFileChange}
          />
          {receiptError ? <p className="text-xs text-destructive">{receiptError}</p> : null}
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-input"
              {...register('isCompleted')}
            />
            <span>{t.maintenance.markCompleted}</span>
          </label>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-input"
              {...register('syncOdometer')}
            />
            <span>{t.maintenance.syncOdometer}</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onBack} disabled={isSubmitting}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t.ai.backToPrompt}
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {isSubmitting ? t.common.saving : t.ai.confirmSaveBtn}
            </Button>
          </div>
        </div>
      </form>
    </div>
  )
}

function SmartServiceEntryContent({
  onClose,
  schedules,
  existingReadings,
  defaultCurrency = 'USD',
  onConfirmSave,
}: Omit<SmartServiceEntryDialogProps, 'open'>) {
  const { language, t } = useLanguage()
  const [prompt, setPrompt] = useState('')
  const [isExtracting, setIsExtracting] = useState(false)
  const [extractError, setExtractError] = useState<string | null>(null)
  const [showSetupHint, setShowSetupHint] = useState(false)
  const [extraction, setExtraction] = useState<SmartServiceExtraction | null>(null)
  const [meta, setMeta] = useState<AiExtractionMeta | null>(null)

  const handleExtract = async (event: React.FormEvent) => {
    event.preventDefault()
    if (prompt.trim().length < 3) return

    setExtractError(null)
    setShowSetupHint(false)
    setIsExtracting(true)

    try {
      const result = await extractSmartServiceEntry({
        prompt: prompt.trim(),
        defaultCurrency,
        language,
        schedules,
      })
      setExtraction(result.extraction)
      setMeta(result.meta)
    } catch (err) {
      if (
        err instanceof AiFeatureError &&
        (err.code === 'AI_NOT_CONFIGURED' ||
          err.code === 'FUNCTION_NOT_DEPLOYED' ||
          err.code === 'FUNCTION_UNREACHABLE')
      ) {
        setShowSetupHint(true)
      }
      setExtractError(getErrorMessage(err, 'Unable to extract maintenance details.'))
    } finally {
      setIsExtracting(false)
    }
  }

  if (extraction) {
    return (
      <SmartEntryConfirmationForm
        extraction={extraction}
        meta={meta}
        schedules={schedules}
        existingReadings={existingReadings}
        defaultCurrency={defaultCurrency}
        onBack={() => setExtraction(null)}
        onClose={onClose}
        onConfirmSave={onConfirmSave}
      />
    )
  }

  return (
    <form onSubmit={(event) => void handleExtract(event)} className="space-y-4">
      {extractError ? (
        <Alert variant="destructive" className="space-y-1.5">
          <p>{extractError}</p>
          {showSetupHint ? (
            <div className="border-t border-destructive/20 pt-1.5 text-xs">
              <p className="font-medium">{t.ai.setupHintTitle}</p>
              <p className="mt-0.5">{t.ai.setupHintDesc}</p>
            </div>
          ) : null}
        </Alert>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="smart-entry-prompt">{t.ai.promptLabel}</Label>
        <Textarea
          id="smart-entry-prompt"
          rows={4}
          placeholder={t.ai.promptPlaceholder}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
        />
      </div>

      <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3">
        <p className="text-xs font-medium text-muted-foreground">{t.ai.examplesLabel}</p>
        <div className="space-y-1.5">
          {[t.ai.example1, t.ai.example2].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setPrompt(sample)}
              className="block w-full rounded-md border border-border bg-card px-2.5 py-2 text-left text-xs text-foreground transition-colors hover:bg-accent"
            >
              “{sample}”
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isExtracting}>
          {t.common.cancel}
        </Button>
        <Button type="submit" disabled={isExtracting || prompt.trim().length < 3}>
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {isExtracting ? t.ai.extractingBtn : t.ai.extractBtn}
        </Button>
      </div>
    </form>
  )
}

export function SmartServiceEntryDialog({
  open,
  onClose,
  schedules,
  existingReadings,
  defaultCurrency,
  onConfirmSave,
}: SmartServiceEntryDialogProps) {
  const { t } = useLanguage()

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t.ai.smartEntryTitle}
      description={t.ai.smartEntryDesc}
      className="max-w-xl"
    >
      {open ? (
        <SmartServiceEntryContent
          key="smart-entry"
          onClose={onClose}
          schedules={schedules}
          existingReadings={existingReadings}
          defaultCurrency={defaultCurrency}
          onConfirmSave={onConfirmSave}
        />
      ) : null}
    </Dialog>
  )
}
