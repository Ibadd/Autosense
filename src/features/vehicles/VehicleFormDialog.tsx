import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLanguage } from '@/features/preferences/useLanguage'
import {
  vehicleFormSchema,
  type VehicleFormInput,
  type VehicleFormValues,
} from '@/features/vehicles/schemas'
import { getErrorMessage } from '@/lib/errors'
import type { Vehicle } from '@/types/domain'

interface VehicleFormDialogProps {
  open: boolean
  onClose: () => void
  vehicle?: Vehicle | null
  onSubmit: (values: VehicleFormValues) => Promise<void>
}

function getDefaultValues(vehicle?: Vehicle | null): VehicleFormInput {
  return {
    make: vehicle?.make ?? '',
    model: vehicle?.model ?? '',
    modelYear:
      vehicle?.modelYear !== null && vehicle?.modelYear !== undefined
        ? String(vehicle.modelYear)
        : '',
    nickname: vehicle?.nickname ?? '',
    licensePlate: vehicle?.licensePlate ?? '',
    variant: vehicle?.variant ?? '',
    engine: vehicle?.engine ?? '',
    transmission: vehicle?.transmission ?? '',
    fuelType: vehicle?.fuelType ?? '',
    initialOdometerKm: '',
  }
}

function VehicleFormContent({
  onClose,
  vehicle,
  onSubmit,
}: Omit<VehicleFormDialogProps, 'open'>) {
  const isEditing = Boolean(vehicle)
  const { t } = useLanguage()
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<VehicleFormInput, unknown, VehicleFormValues>({
    resolver: zodResolver(vehicleFormSchema),
    defaultValues: getDefaultValues(vehicle),
  })

  const handleFormSubmit = async (values: VehicleFormValues) => {
    setServerError(null)
    try {
      await onSubmit(values)
      onClose()
    } catch (err) {
      setServerError(getErrorMessage(err, 'Unable to save vehicle.'))
    }
  }

  return (
    <>
      {serverError ? (
        <Alert variant="destructive" className="mb-4">
          {serverError}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="vehicle-make">{t.garage.make} *</Label>
            <Input id="vehicle-make" placeholder="e.g. Toyota, Honda" {...register('make')} />
            {errors.make ? <p className="text-xs text-destructive">{errors.make.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="vehicle-model">{t.garage.model} *</Label>
            <Input id="vehicle-model" placeholder="e.g. Corolla, Civic" {...register('model')} />
            {errors.model ? (
              <p className="text-xs text-destructive">{errors.model.message}</p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="vehicle-year">{t.garage.modelYear}</Label>
            <Input
              id="vehicle-year"
              inputMode="numeric"
              placeholder="e.g. 2016"
              {...register('modelYear')}
            />
            {errors.modelYear ? (
              <p className="text-xs text-destructive">{errors.modelYear.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="vehicle-nickname">{t.garage.nickname}</Label>
            <Input
              id="vehicle-nickname"
              placeholder="e.g. Daily Commuter"
              {...register('nickname')}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="vehicle-variant">{t.garage.variant}</Label>
            <Input id="vehicle-variant" placeholder="e.g. 1.8 G" {...register('variant')} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="vehicle-plate">{t.garage.licensePlate}</Label>
            <Input id="vehicle-plate" placeholder={t.common.optional} {...register('licensePlate')} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="vehicle-engine">{t.garage.engine}</Label>
            <Input id="vehicle-engine" placeholder="e.g. 1.5L I4" {...register('engine')} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="vehicle-transmission">{t.garage.transmission}</Label>
            <Input
              id="vehicle-transmission"
              placeholder="e.g. AT, MT"
              {...register('transmission')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="vehicle-fuel">{t.garage.fuelType}</Label>
            <Input
              id="vehicle-fuel"
              placeholder="e.g. Petrol, Diesel"
              {...register('fuelType')}
            />
          </div>
        </div>

        {!isEditing ? (
          <div className="space-y-1.5 border-t border-border pt-4">
            <Label htmlFor="vehicle-initial-odometer">{t.garage.initialOdometer}</Label>
            <Input
              id="vehicle-initial-odometer"
              inputMode="numeric"
              placeholder="e.g. 84500"
              {...register('initialOdometerKm')}
            />
            {errors.initialOdometerKm ? (
              <p className="text-xs text-destructive">{errors.initialOdometerKm.message}</p>
            ) : (
              <p className="text-xs text-muted-foreground">{t.garage.initialOdometerHint}</p>
            )}
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t.common.cancel}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? t.common.saving
              : isEditing
                ? t.garage.saveChanges
                : t.garage.addVehicle}
          </Button>
        </div>
      </form>
    </>
  )
}

export function VehicleFormDialog({
  open,
  onClose,
  vehicle,
  onSubmit,
}: VehicleFormDialogProps) {
  const isEditing = Boolean(vehicle)
  const { t } = useLanguage()

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEditing ? t.garage.editVehicle : t.garage.addVehicle}
      description={t.garage.formDesc}
    >
      {open ? (
        <VehicleFormContent
          key={vehicle?.id ?? 'new-vehicle'}
          vehicle={vehicle}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      ) : null}
    </Dialog>
  )
}
