import { useState, type ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { MAINTENANCE_CATEGORIES } from '@/features/maintenance/constants'
import {
  maintenanceRecordSchema,
  validateReceiptFile,
  type MaintenanceRecordFormInput,
  type MaintenanceRecordFormValues,
} from '@/features/maintenance/schemas'
import { validateOdometerChronology } from '@/features/odometer/validation'
import { useLanguage } from '@/features/preferences/useLanguage'
import { usePwa } from '@/features/pwa/usePwa'
import { getErrorMessage } from '@/lib/errors'
import { getTodayIsoDate } from '@/lib/format'
import type {
  MaintenanceRecord,
  MaintenanceSchedule,
  OdometerReading,
} from '@/types/domain'

interface RecordFormDialogProps {
  open: boolean
  onClose: () => void
  schedules: MaintenanceSchedule[]
  existingReadings: OdometerReading[]
  defaultCurrency?: string
  editingRecord?: MaintenanceRecord | null
  presetSchedule?: MaintenanceSchedule | null
  onSubmit: (payload: {
    values: MaintenanceRecordFormValues
    receiptFile: File | null
    removeExistingReceipt: boolean
  }) => Promise<void>
}

function getDefaults(
  editingRecord?: MaintenanceRecord | null,
  presetSchedule?: MaintenanceSchedule | null,
  defaultCurrency = 'USD',
): MaintenanceRecordFormInput {
  return {
    maintenanceScheduleId: editingRecord?.maintenanceScheduleId ?? presetSchedule?.id ?? '',
    serviceDate: editingRecord?.serviceDate ?? getTodayIsoDate(),
    odometerKm:
      editingRecord?.odometerKm !== null && editingRecord?.odometerKm !== undefined
        ? String(editingRecord.odometerKm)
        : '',
    title: editingRecord?.title ?? presetSchedule?.itemName ?? '',
    category: editingRecord?.category ?? presetSchedule?.category ?? '',
    description: editingRecord?.description ?? '',
    workshopName: editingRecord?.workshopName ?? '',
    costAmount:
      editingRecord?.costAmount !== null && editingRecord?.costAmount !== undefined
        ? String(editingRecord.costAmount)
        : '',
    currencyCode: editingRecord?.currencyCode ?? defaultCurrency,
    isCompleted: editingRecord ? editingRecord.isCompleted : true,
    notes: editingRecord?.notes ?? '',
    syncOdometer: !editingRecord,
  }
}

function RecordFormContent({
  onClose,
  schedules,
  existingReadings,
  defaultCurrency,
  editingRecord,
  presetSchedule,
  onSubmit,
}: Omit<RecordFormDialogProps, 'open'>) {
  const isEditing = Boolean(editingRecord)
  const { t } = useLanguage()
  const { isOnline } = usePwa()
  const [serverError, setServerError] = useState<string | null>(null)
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptError, setReceiptError] = useState<string | null>(null)
  const [removeExistingReceipt, setRemoveExistingReceipt] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<MaintenanceRecordFormInput, unknown, MaintenanceRecordFormValues>({
    resolver: zodResolver(maintenanceRecordSchema),
    defaultValues: getDefaults(editingRecord, presetSchedule, defaultCurrency),
  })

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
    setRemoveExistingReceipt(false)
  }

  const handleFormSubmit = async (values: MaintenanceRecordFormValues) => {
    setServerError(null)

    if (receiptError) return

    if (!isEditing && values.syncOdometer && values.odometerKm !== null) {
      const check = validateOdometerChronology(
        { readingDate: values.serviceDate, odometerKm: values.odometerKm },
        existingReadings,
      )
      if (!check.valid) {
        setServerError(
          `${check.reason ?? 'Odometer reading conflicts with history.'}`,
        )
        return
      }
    }

    try {
      await onSubmit({
        values,
        receiptFile: isOnline ? receiptFile : null,
        removeExistingReceipt,
      })
      onClose()
    } catch (err) {
      setServerError(getErrorMessage(err, 'Unable to save service record.'))
    }
  }

  return (
    <>
      {!isOnline && !isEditing ? (
        <Alert variant="info" className="mb-4">
          {t.pwa.offlineWriteNotice}
        </Alert>
      ) : null}

      {serverError ? (
        <Alert variant="destructive" className="mb-4">
          {serverError}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="rec-date">{t.maintenance.serviceDateLabel}</Label>
            <Input id="rec-date" type="date" {...register('serviceDate')} />
            {errors.serviceDate ? (
              <p className="text-xs text-destructive">{errors.serviceDate.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rec-odometer">{t.maintenance.serviceOdoLabel}</Label>
            <Input
              id="rec-odometer"
              inputMode="numeric"
              className="tabular-nums"
              placeholder="85200"
              {...register('odometerKm')}
            />
            {errors.odometerKm ? (
              <p className="text-xs text-destructive">{errors.odometerKm.message}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="rec-schedule">{t.maintenance.linkedScheduleLabel}</Label>
          <Select
            id="rec-schedule"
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
          <p className="text-xs text-muted-foreground">{t.maintenance.linkedScheduleHint}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="rec-title">{t.maintenance.recordTitleLabel}</Label>
            <Input
              id="rec-title"
              placeholder="e.g. Engine oil & filter change"
              {...register('title')}
            />
            {errors.title ? <p className="text-xs text-destructive">{errors.title.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rec-category">{t.maintenance.categoryLabel}</Label>
            <Select id="rec-category" {...register('category')}>
              <option value="">{t.common.uncategorized}</option>
              {MAINTENANCE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-3.5 sm:p-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rec-cost">{t.maintenance.recordCostLabel}</Label>
              <Input
                id="rec-cost"
                inputMode="decimal"
                className="tabular-nums"
                placeholder={t.common.optional}
                {...register('costAmount')}
              />
              {errors.costAmount ? (
                <p className="text-xs text-destructive">{errors.costAmount.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rec-currency">{t.maintenance.currencyLabel}</Label>
              <Input id="rec-currency" placeholder="USD / IDR" {...register('currencyCode')} />
              {errors.currencyCode ? (
                <p className="text-xs text-destructive">{errors.currencyCode.message}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rec-workshop">{t.maintenance.workshopLabel}</Label>
            <Input id="rec-workshop" placeholder={t.common.optional} {...register('workshopName')} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="rec-description">{t.maintenance.descriptionLabel}</Label>
          <Textarea
            id="rec-description"
            placeholder={t.common.optional}
            {...register('description')}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="rec-notes">{t.maintenance.additionalNotesLabel}</Label>
          <Textarea id="rec-notes" placeholder={t.common.optional} {...register('notes')} />
        </div>

        <div className="space-y-2 border-t border-border pt-4">
          <Label htmlFor="rec-receipt">{t.maintenance.receiptLabel}</Label>
          <Input
            id="rec-receipt"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            disabled={!isOnline}
            onChange={handleFileChange}
          />
          {!isOnline ? (
            <p className="text-xs text-status-soon-foreground rounded-lg border border-status-soon-foreground/15 bg-status-soon/70 px-3 py-2">
              {t.pwa.offlineReceiptDisabledHint}
            </p>
          ) : null}
          {receiptError ? <p className="text-xs text-destructive">{receiptError}</p> : null}
          {editingRecord?.receiptPath && !removeExistingReceipt && !receiptFile ? (
            <div className="flex items-center justify-between rounded-md bg-muted px-3 py-2 text-xs">
              <span className="text-muted-foreground">{t.maintenance.receiptAttached}</span>
              <Button variant="ghost" size="sm" onClick={() => setRemoveExistingReceipt(true)}>
                {t.maintenance.removeReceipt}
              </Button>
            </div>
          ) : null}
          {removeExistingReceipt ? (
            <p className="text-xs text-muted-foreground">{t.maintenance.receiptWillRemove}</p>
          ) : null}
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

          {!isEditing ? (
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-input"
                {...register('syncOdometer')}
              />
              <span>{t.maintenance.syncOdometer}</span>
            </label>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t.common.cancel}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? t.common.saving
              : isEditing
                ? t.garage.saveChanges
                : t.maintenance.saveRecordBtn}
          </Button>
        </div>
      </form>
    </>
  )
}

export function RecordFormDialog({
  open,
  onClose,
  schedules,
  existingReadings,
  defaultCurrency,
  editingRecord,
  presetSchedule,
  onSubmit,
}: RecordFormDialogProps) {
  const isEditing = Boolean(editingRecord)
  const { t } = useLanguage()

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEditing ? t.maintenance.editRecordTitle : t.maintenance.addRecordTitle}
      description={t.maintenance.recordFormDesc}
      className="max-w-xl"
    >
      {open ? (
        <RecordFormContent
          key={editingRecord?.id ?? presetSchedule?.id ?? 'new-record'}
          schedules={schedules}
          existingReadings={existingReadings}
          defaultCurrency={defaultCurrency}
          editingRecord={editingRecord}
          presetSchedule={presetSchedule}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      ) : null}
    </Dialog>
  )
}
