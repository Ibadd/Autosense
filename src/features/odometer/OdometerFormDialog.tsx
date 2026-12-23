import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  odometerFormSchema,
  validateOdometerChronology,
  type OdometerFormInput,
  type OdometerFormValues,
} from '@/features/odometer/validation'
import { useLanguage } from '@/features/preferences/useLanguage'
import { usePwa } from '@/features/pwa/usePwa'
import { getErrorMessage } from '@/lib/errors'
import { getTodayIsoDate } from '@/lib/format'
import type { OdometerReading } from '@/types/domain'

interface OdometerFormDialogProps {
  open: boolean
  onClose: () => void
  existingReadings: OdometerReading[]
  editingReading?: OdometerReading | null
  onSubmit: (values: OdometerFormValues) => Promise<void>
}

function getDefaults(reading?: OdometerReading | null): OdometerFormInput {
  return {
    readingDate: reading?.readingDate ?? getTodayIsoDate(),
    odometerKm: reading ? String(reading.odometerKm) : '',
    notes: reading?.notes ?? '',
  }
}

function OdometerFormContent({
  onClose,
  existingReadings,
  editingReading,
  onSubmit,
}: Omit<OdometerFormDialogProps, 'open'>) {
  const isEditing = Boolean(editingReading)
  const { t } = useLanguage()
  const { isOnline } = usePwa()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<OdometerFormInput, unknown, OdometerFormValues>({
    resolver: zodResolver(odometerFormSchema),
    defaultValues: getDefaults(editingReading),
  })

  const handleFormSubmit = async (values: OdometerFormValues) => {
    setErrorMessage(null)

    const chronology = validateOdometerChronology(
      { readingDate: values.readingDate, odometerKm: values.odometerKm },
      existingReadings,
      editingReading?.id,
    )

    if (!chronology.valid) {
      setErrorMessage(chronology.reason ?? 'Odometer reading conflicts with existing history.')
      return
    }

    try {
      await onSubmit(values)
      onClose()
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to save odometer reading.'))
    }
  }

  return (
    <>
      {!isOnline && !isEditing ? (
        <Alert variant="info" className="mb-4">
          {t.pwa.offlineWriteNotice}
        </Alert>
      ) : null}

      {errorMessage ? (
        <Alert variant="destructive" className="mb-4">
          {errorMessage}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="odometer-date">{t.odometer.readingDate}</Label>
            <Input id="odometer-date" type="date" {...register('readingDate')} />
            {errors.readingDate ? (
              <p className="text-xs text-destructive">{errors.readingDate.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="odometer-km">{t.odometer.odometerKm}</Label>
            <Input
              id="odometer-km"
              inputMode="numeric"
              placeholder="e.g. 92450"
              {...register('odometerKm')}
            />
            {errors.odometerKm ? (
              <p className="text-xs text-destructive">{errors.odometerKm.message}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="odometer-notes">{t.odometer.notes}</Label>
          <Textarea id="odometer-notes" placeholder={t.common.optional} {...register('notes')} />
          {errors.notes ? <p className="text-xs text-destructive">{errors.notes.message}</p> : null}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t.common.cancel}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? t.common.saving
              : isEditing
                ? t.odometer.saveCorrection
                : t.odometer.saveReading}
          </Button>
        </div>
      </form>
    </>
  )
}

export function OdometerFormDialog({
  open,
  onClose,
  existingReadings,
  editingReading,
  onSubmit,
}: OdometerFormDialogProps) {
  const isEditing = Boolean(editingReading)
  const { t } = useLanguage()

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEditing ? t.odometer.editOdometer : t.odometer.updateOdometer}
      description={isEditing ? t.odometer.editDesc : t.odometer.addDesc}
    >
      {open ? (
        <OdometerFormContent
          key={editingReading?.id ?? 'new-reading'}
          existingReadings={existingReadings}
          editingReading={editingReading}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      ) : null}
    </Dialog>
  )
}
