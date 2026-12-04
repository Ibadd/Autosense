import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  MAINTENANCE_CATEGORIES,
  SUGGESTED_MAINTENANCE_ITEMS,
} from '@/features/maintenance/constants'
import {
  maintenanceScheduleSchema,
  type MaintenanceScheduleFormInput,
  type MaintenanceScheduleFormValues,
} from '@/features/maintenance/schemas'
import { useLanguage } from '@/features/preferences/useLanguage'
import { getErrorMessage } from '@/lib/errors'
import type { MaintenanceSchedule } from '@/types/domain'

interface ScheduleFormDialogProps {
  open: boolean
  onClose: () => void
  schedule?: MaintenanceSchedule | null
  defaultDueSoonKm?: number
  defaultDueSoonDays?: number
  onSubmit: (values: MaintenanceScheduleFormValues) => Promise<void>
}

function getDefaults(
  schedule?: MaintenanceSchedule | null,
  defaultDueSoonKm = 500,
  defaultDueSoonDays = 14,
): MaintenanceScheduleFormInput {
  return {
    itemName: schedule?.itemName ?? '',
    category: schedule?.category ?? '',
    intervalKm:
      schedule?.intervalKm !== null && schedule?.intervalKm !== undefined
        ? String(schedule.intervalKm)
        : '',
    intervalMonths:
      schedule?.intervalMonths !== null && schedule?.intervalMonths !== undefined
        ? String(schedule.intervalMonths)
        : '',
    dueSoonThresholdKm:
      schedule?.dueSoonThresholdKm !== null && schedule?.dueSoonThresholdKm !== undefined
        ? String(schedule.dueSoonThresholdKm)
        : schedule
          ? ''
          : String(defaultDueSoonKm),
    dueSoonThresholdDays:
      schedule?.dueSoonThresholdDays !== null && schedule?.dueSoonThresholdDays !== undefined
        ? String(schedule.dueSoonThresholdDays)
        : schedule
          ? ''
          : String(defaultDueSoonDays),
    baselineLastServiceDate: schedule?.baselineLastServiceDate ?? '',
    baselineLastServiceOdometerKm:
      schedule?.baselineLastServiceOdometerKm !== null &&
      schedule?.baselineLastServiceOdometerKm !== undefined
        ? String(schedule.baselineLastServiceOdometerKm)
        : '',
    scheduleSourceNote: schedule?.scheduleSourceNote ?? '',
    isActive: schedule ? schedule.isActive : true,
  }
}

function ScheduleFormContent({
  onClose,
  schedule,
  defaultDueSoonKm,
  defaultDueSoonDays,
  onSubmit,
}: Omit<ScheduleFormDialogProps, 'open'>) {
  const isEditing = Boolean(schedule)
  const { t } = useLanguage()
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<MaintenanceScheduleFormInput, unknown, MaintenanceScheduleFormValues>({
    resolver: zodResolver(maintenanceScheduleSchema),
    defaultValues: getDefaults(schedule, defaultDueSoonKm, defaultDueSoonDays),
  })

  const applySuggestion = (itemName: string, category: string) => {
    setValue('itemName', itemName, { shouldValidate: true })
    setValue('category', category)
  }

  const handleFormSubmit = async (values: MaintenanceScheduleFormValues) => {
    setServerError(null)
    try {
      await onSubmit(values)
      onClose()
    } catch (err) {
      setServerError(getErrorMessage(err, 'Unable to save schedule.'))
    }
  }

  return (
    <>
      {serverError ? (
        <Alert variant="destructive" className="mb-4">
          {serverError}
        </Alert>
      ) : null}

      {!isEditing ? (
        <div className="mb-4 space-y-2 rounded-md border border-border bg-muted/40 p-3">
          <p className="text-xs font-medium text-foreground">{t.maintenance.quickPickHint}</p>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_MAINTENANCE_ITEMS.map((item) => (
              <button
                key={item.itemName}
                type="button"
                onClick={() => applySuggestion(item.itemName, item.category)}
                className="rounded-full border border-border bg-card px-2.5 py-1 text-xs text-foreground transition-colors hover:bg-accent"
              >
                {item.itemName}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sched-item-name">{t.maintenance.itemNameLabel}</Label>
            <Input
              id="sched-item-name"
              placeholder="e.g. Engine oil, Cabin filter"
              {...register('itemName')}
            />
            {errors.itemName ? (
              <p className="text-xs text-destructive">{errors.itemName.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sched-category">{t.maintenance.categoryLabel}</Label>
            <Select id="sched-category" {...register('category')}>
              <option value="">{t.common.uncategorized}</option>
              {MAINTENANCE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sched-interval-km">{t.maintenance.intervalKmLabel}</Label>
            <Input
              id="sched-interval-km"
              inputMode="numeric"
              placeholder="5000"
              {...register('intervalKm')}
            />
            {errors.intervalKm ? (
              <p className="text-xs text-destructive">{errors.intervalKm.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sched-interval-months">{t.maintenance.intervalMonthsLabel}</Label>
            <Input
              id="sched-interval-months"
              inputMode="numeric"
              placeholder="6"
              {...register('intervalMonths')}
            />
            {errors.intervalMonths ? (
              <p className="text-xs text-destructive">{errors.intervalMonths.message}</p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sched-soon-km">{t.maintenance.dueSoonKmLabel}</Label>
            <Input
              id="sched-soon-km"
              inputMode="numeric"
              placeholder="500"
              {...register('dueSoonThresholdKm')}
            />
            {errors.dueSoonThresholdKm ? (
              <p className="text-xs text-destructive">{errors.dueSoonThresholdKm.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sched-soon-days">{t.maintenance.dueSoonDaysLabel}</Label>
            <Input
              id="sched-soon-days"
              inputMode="numeric"
              placeholder="14"
              {...register('dueSoonThresholdDays')}
            />
            {errors.dueSoonThresholdDays ? (
              <p className="text-xs text-destructive">{errors.dueSoonThresholdDays.message}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-3 border-t border-border pt-4">
          <div>
            <p className="text-sm font-medium text-foreground">{t.maintenance.baselineTitle}</p>
            <p className="text-xs text-muted-foreground">{t.maintenance.baselineDesc}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sched-baseline-date">{t.maintenance.lastServiceDateLabel}</Label>
              <Input
                id="sched-baseline-date"
                type="date"
                {...register('baselineLastServiceDate')}
              />
              {errors.baselineLastServiceDate ? (
                <p className="text-xs text-destructive">
                  {errors.baselineLastServiceDate.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sched-baseline-km">{t.maintenance.lastServiceKmLabel}</Label>
              <Input
                id="sched-baseline-km"
                inputMode="numeric"
                placeholder="80000"
                {...register('baselineLastServiceOdometerKm')}
              />
              {errors.baselineLastServiceOdometerKm ? (
                <p className="text-xs text-destructive">
                  {errors.baselineLastServiceOdometerKm.message}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="sched-source-note">{t.maintenance.sourceNoteLabel}</Label>
          <Textarea
            id="sched-source-note"
            placeholder={t.common.optional}
            {...register('scheduleSourceNote')}
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-foreground">
          <input type="checkbox" className="h-4 w-4 rounded border-input" {...register('isActive')} />
          <span>{t.maintenance.scheduleIsActive}</span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t.common.cancel}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? t.common.saving
              : isEditing
                ? t.maintenance.saveScheduleBtn
                : t.maintenance.addSchedule}
          </Button>
        </div>
      </form>
    </>
  )
}

export function ScheduleFormDialog({
  open,
  onClose,
  schedule,
  defaultDueSoonKm,
  defaultDueSoonDays,
  onSubmit,
}: ScheduleFormDialogProps) {
  const isEditing = Boolean(schedule)
  const { t } = useLanguage()

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEditing ? t.maintenance.editScheduleTitle : t.maintenance.addScheduleTitle}
      description={t.maintenance.scheduleFormDesc}
      className="max-w-xl"
    >
      {open ? (
        <ScheduleFormContent
          key={schedule?.id ?? 'new-schedule'}
          schedule={schedule}
          defaultDueSoonKm={defaultDueSoonKm}
          defaultDueSoonDays={defaultDueSoonDays}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      ) : null}
    </Dialog>
  )
}
