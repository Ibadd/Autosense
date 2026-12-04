import { useState, type ChangeEvent } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Plus,
  ScanLine,
  Trash2,
} from 'lucide-react'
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
  extractReceiptData,
  type AiExtractionMeta,
} from '@/features/ai/api'
import { MAINTENANCE_CATEGORIES } from '@/features/maintenance/constants'
import {
  maintenanceRecordSchema,
  validateReceiptFile,
  type MaintenanceRecordFormValues,
} from '@/features/maintenance/schemas'
import { validateOdometerChronology } from '@/features/odometer/validation'
import { useLanguage } from '@/features/preferences/useLanguage'
import type { MissingAiField, ReceiptExtraction } from '@/lib/ai/schemas'
import { getErrorMessage } from '@/lib/errors'
import { formatCurrency } from '@/lib/format'
import type { MaintenanceSchedule, OdometerReading } from '@/types/domain'

interface ReceiptExtractionDialogProps {
  open: boolean
  onClose: () => void
  schedules: MaintenanceSchedule[]
  existingReadings: OdometerReading[]
  defaultCurrency?: string
  onConfirmSaveItem: (payload: {
    values: MaintenanceRecordFormValues
    receiptFile: File | null
    removeExistingReceipt: boolean
  }) => Promise<void>
}

interface EditableReceiptItem {
  id: string
  title: string
  category: string
  description: string
  costAmount: string
  maintenanceScheduleId: string
}

function ReceiptReviewForm({
  extraction,
  meta,
  file,
  schedules,
  existingReadings,
  defaultCurrency,
  onBack,
  onClose,
  onConfirmSaveItem,
}: {
  extraction: ReceiptExtraction
  meta: AiExtractionMeta | null
  file: File
  schedules: MaintenanceSchedule[]
  existingReadings: OdometerReading[]
  defaultCurrency: string
  onBack: () => void
  onClose: () => void
  onConfirmSaveItem: ReceiptExtractionDialogProps['onConfirmSaveItem']
}) {
  const { language, t } = useLanguage()

  const [workshopName, setWorkshopName] = useState(extraction.workshopName ?? '')
  const [serviceDate, setServiceDate] = useState(extraction.serviceDate ?? '')
  const [odometerKm, setOdometerKm] = useState(
    extraction.odometerKm !== null ? String(extraction.odometerKm) : '',
  )
  const [currencyCode, setCurrencyCode] = useState(extraction.currencyCode ?? defaultCurrency)
  const [notes, setNotes] = useState(extraction.notes ?? '')
  const [attachReceipt, setAttachReceipt] = useState(true)
  const [syncOdometer, setSyncOdometer] = useState(extraction.odometerKm !== null)

  const [items, setItems] = useState<EditableReceiptItem[]>(() =>
    extraction.items.map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category ?? '',
      description: item.description ?? '',
      costAmount: item.costAmount !== null ? String(item.costAmount) : '',
      maintenanceScheduleId: item.suggestedScheduleId ?? '',
    })),
  )

  const [formError, setFormError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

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

  const updateItem = (id: string, patch: Partial<EditableReceiptItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }

  const addBlankItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}-${prev.length}`,
        title: '',
        category: '',
        description: '',
        costAmount: '',
        maintenanceScheduleId: '',
      },
    ])
  }

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
  }

  const handleConfirmAll = async (event: React.FormEvent) => {
    event.preventDefault()
    setFormError(null)

    if (!/^\d{4}-\d{2}-\d{2}$/.test(serviceDate.trim())) {
      setFormError(t.ai.serviceDateRequiredError)
      return
    }

    const nonEmptyItems = items.filter((item) => item.title.trim().length > 0)
    if (nonEmptyItems.length === 0) {
      setFormError(t.ai.atLeastOneItemError)
      return
    }

    const trimmedOdo = odometerKm.trim()
    let parsedOdo: number | null = null
    if (trimmedOdo.length > 0) {
      const n = Number(trimmedOdo)
      if (!Number.isInteger(n) || n < 0 || n > 5_000_000) {
        setFormError(t.ai.invalidOdometerError)
        return
      }
      parsedOdo = n
    }

    if (syncOdometer && parsedOdo !== null) {
      const check = validateOdometerChronology(
        { readingDate: serviceDate.trim(), odometerKm: parsedOdo },
        existingReadings,
      )
      if (!check.valid) {
        setFormError(check.reason ?? 'Odometer reading conflicts with history.')
        return
      }
    }

    const validatedPayloads: MaintenanceRecordFormValues[] = []
    for (let idx = 0; idx < nonEmptyItems.length; idx += 1) {
      const item = nonEmptyItems[idx]
      const parsed = maintenanceRecordSchema.safeParse({
        maintenanceScheduleId: item.maintenanceScheduleId,
        serviceDate: serviceDate.trim(),
        odometerKm: trimmedOdo,
        title: item.title,
        category: item.category,
        description: item.description,
        workshopName,
        costAmount: item.costAmount,
        currencyCode,
        isCompleted: true,
        notes,
        // Only sync odometer once (on the first saved item) so we never create duplicate odometer entries
        syncOdometer: idx === 0 && syncOdometer && parsedOdo !== null,
      })

      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? t.ai.invalidCostError)
        return
      }
      validatedPayloads.push(parsed.data)
    }

    setIsSaving(true)
    try {
      for (const payload of validatedPayloads) {
        await onConfirmSaveItem({
          values: payload,
          receiptFile: attachReceipt ? file : null,
          removeExistingReceipt: false,
        })
      }
      onClose()
    } catch (err) {
      setFormError(getErrorMessage(err, 'Unable to save extracted records.'))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form onSubmit={(event) => void handleConfirmAll(event)} className="space-y-4" noValidate>
      <div className="rounded-md border border-border bg-muted/40 p-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-medium text-foreground">
            <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.ai.reviewBannerTitle}</span>
          </div>
          <Badge variant="outline">
            {t.ai.badge}
            {meta ? ` · ${meta.model}` : ''}
          </Badge>
        </div>
        <p className="mt-1 text-muted-foreground">{t.ai.reviewBannerDesc}</p>

        {extraction.totalCostAmount !== null ? (
          <p className="mt-2 font-medium text-foreground">
            {t.ai.receiptTotalPrinted}{' '}
            {formatCurrency(
              extraction.totalCostAmount,
              extraction.currencyCode ?? defaultCurrency,
              language,
            )}
          </p>
        ) : null}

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

      {formError ? <Alert variant="destructive">{formError}</Alert> : null}

      <div className="space-y-3 rounded-md border border-border p-3">
        <p className="text-xs font-medium text-foreground">{t.ai.receiptMetaTitle}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="rcpt-date">{t.maintenance.serviceDateLabel}</Label>
            <Input
              id="rcpt-date"
              type="date"
              value={serviceDate}
              onChange={(event) => setServiceDate(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rcpt-odo">{t.maintenance.serviceOdoLabel}</Label>
            <Input
              id="rcpt-odo"
              inputMode="numeric"
              placeholder={t.common.optional}
              value={odometerKm}
              onChange={(event) => setOdometerKm(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rcpt-workshop">{t.maintenance.workshopLabel}</Label>
            <Input
              id="rcpt-workshop"
              placeholder={t.common.optional}
              value={workshopName}
              onChange={(event) => setWorkshopName(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rcpt-currency">{t.maintenance.currencyLabel}</Label>
            <Input
              id="rcpt-currency"
              placeholder="USD / IDR"
              value={currencyCode}
              onChange={(event) => setCurrencyCode(event.target.value)}
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="rcpt-notes">{t.maintenance.additionalNotesLabel}</Label>
          <Textarea
            id="rcpt-notes"
            rows={2}
            placeholder={t.common.optional}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-foreground">
            {t.ai.extractedItemsTitle} ({items.length})
          </p>
          <Button type="button" variant="outline" size="sm" onClick={addBlankItem}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t.ai.addItemBtn}
          </Button>
        </div>

        {items.length === 0 ? (
          <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
            {t.ai.noItemsWarning}
          </p>
        ) : (
          <div className="space-y-3">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className="space-y-3 rounded-md border border-border bg-card p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t.ai.itemLabel} #{idx + 1}
                  </span>
                  {items.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeItem(item.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                      {t.ai.removeItemBtn}
                    </Button>
                  ) : null}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>{t.maintenance.recordTitleLabel}</Label>
                    <Input
                      value={item.title}
                      onChange={(event) => updateItem(item.id, { title: event.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>{t.maintenance.recordCostLabel}</Label>
                    <Input
                      inputMode="decimal"
                      placeholder={t.common.optional}
                      value={item.costAmount}
                      onChange={(event) =>
                        updateItem(item.id, { costAmount: event.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>{t.maintenance.categoryLabel}</Label>
                    <Select
                      value={item.category}
                      onChange={(event) => updateItem(item.id, { category: event.target.value })}
                    >
                      <option value="">{t.common.uncategorized}</option>
                      {MAINTENANCE_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>{t.maintenance.linkedScheduleLabel}</Label>
                    <Select
                      value={item.maintenanceScheduleId}
                      onChange={(event) =>
                        updateItem(item.id, { maintenanceScheduleId: event.target.value })
                      }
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
                </div>

                <div className="space-y-1">
                  <Label>{t.maintenance.descriptionLabel}</Label>
                  <Input
                    placeholder={t.common.optional}
                    value={item.description}
                    onChange={(event) =>
                      updateItem(item.id, { description: event.target.value })
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-border pt-3">
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-input"
            checked={attachReceipt}
            onChange={(event) => setAttachReceipt(event.target.checked)}
          />
          <span>{t.ai.attachReceiptToRecords}</span>
        </label>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-input"
            checked={syncOdometer}
            onChange={(event) => setSyncOdometer(event.target.checked)}
          />
          <span>{t.ai.syncOdometerReceipt}</span>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onBack} disabled={isSaving}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t.ai.backToUpload}
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
            {t.common.cancel}
          </Button>
          <Button type="submit" disabled={isSaving || items.length === 0}>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {isSaving
              ? t.ai.savingRecordsBtn
              : `${t.ai.confirmSaveReceiptBtn} (${items.length})`}
          </Button>
        </div>
      </div>
    </form>
  )
}

function ReceiptExtractionContent({
  onClose,
  schedules,
  existingReadings,
  defaultCurrency = 'USD',
  onConfirmSaveItem,
}: Omit<ReceiptExtractionDialogProps, 'open'>) {
  const { language, t } = useLanguage()
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [isExtracting, setIsExtracting] = useState(false)
  const [extractError, setExtractError] = useState<string | null>(null)
  const [showSetupHint, setShowSetupHint] = useState(false)
  const [extraction, setExtraction] = useState<ReceiptExtraction | null>(null)
  const [meta, setMeta] = useState<AiExtractionMeta | null>(null)

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    setFileError(null)
    setExtractError(null)
    if (!file) {
      setSelectedFile(null)
      return
    }
    const validationError = validateReceiptFile(file)
    if (validationError) {
      setFileError(validationError)
      setSelectedFile(null)
      return
    }
    setSelectedFile(file)
  }

  const handleExtract = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!selectedFile) return

    setExtractError(null)
    setShowSetupHint(false)
    setIsExtracting(true)

    try {
      const result = await extractReceiptData({
        file: selectedFile,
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
      setExtractError(getErrorMessage(err, 'Unable to extract receipt details.'))
    } finally {
      setIsExtracting(false)
    }
  }

  if (extraction && selectedFile) {
    return (
      <ReceiptReviewForm
        extraction={extraction}
        meta={meta}
        file={selectedFile}
        schedules={schedules}
        existingReadings={existingReadings}
        defaultCurrency={defaultCurrency}
        onBack={() => setExtraction(null)}
        onClose={onClose}
        onConfirmSaveItem={onConfirmSaveItem}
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
        <Label htmlFor="ai-receipt-file">{t.ai.uploadReceiptLabel}</Label>
        <Input
          id="ai-receipt-file"
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={handleFileChange}
        />
        <p className="text-xs text-muted-foreground">{t.ai.uploadReceiptHint}</p>
        {fileError ? <p className="text-xs text-destructive">{fileError}</p> : null}
      </div>

      {selectedFile ? (
        <div className="flex items-center gap-2.5 rounded-md border border-border bg-muted/40 px-3 py-2.5 text-xs">
          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-foreground">{selectedFile.name}</p>
            <p className="text-muted-foreground">
              {(selectedFile.size / 1024).toFixed(0)} KB · {selectedFile.type}
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isExtracting}>
          {t.common.cancel}
        </Button>
        <Button type="submit" disabled={isExtracting || !selectedFile}>
          <ScanLine className="h-4 w-4" aria-hidden="true" />
          {isExtracting ? t.ai.extractingReceiptBtn : t.ai.extractReceiptBtn}
        </Button>
      </div>
    </form>
  )
}

export function ReceiptExtractionDialog({
  open,
  onClose,
  schedules,
  existingReadings,
  defaultCurrency,
  onConfirmSaveItem,
}: ReceiptExtractionDialogProps) {
  const { t } = useLanguage()

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t.ai.receiptTitle}
      description={t.ai.receiptDesc}
      className="max-w-2xl"
    >
      {open ? (
        <ReceiptExtractionContent
          key="receipt-extraction"
          onClose={onClose}
          schedules={schedules}
          existingReadings={existingReadings}
          defaultCurrency={defaultCurrency}
          onConfirmSaveItem={onConfirmSaveItem}
        />
      ) : null}
    </Dialog>
  )
}
