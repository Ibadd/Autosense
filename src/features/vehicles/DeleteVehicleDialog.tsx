import { useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useLanguage } from '@/features/preferences/useLanguage'
import { getErrorMessage } from '@/lib/errors'
import { formatVehicleTitle } from '@/lib/format'
import type { Vehicle } from '@/types/domain'

interface DeleteVehicleDialogProps {
  vehicle: Vehicle | null
  onClose: () => void
  onConfirm: (vehicleId: string) => Promise<void>
}

export function DeleteVehicleDialog({ vehicle, onClose, onConfirm }: DeleteVehicleDialogProps) {
  const { t } = useLanguage()
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!vehicle) return null

  const handleDelete = async () => {
    setError(null)
    setIsDeleting(true)
    try {
      await onConfirm(vehicle.id)
      onClose()
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to delete vehicle.'))
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <Dialog
      open={Boolean(vehicle)}
      onClose={onClose}
      title={t.garage.deleteTitle}
      description={formatVehicleTitle(vehicle)}
    >
      {error ? (
        <Alert variant="destructive" className="mb-4">
          {error}
        </Alert>
      ) : null}

      <p className="text-sm text-muted-foreground">{t.garage.deleteWarning}</p>

      <div className="mt-6 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={isDeleting}>
          {t.common.cancel}
        </Button>
        <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
          {isDeleting ? t.common.deleting : t.garage.deleteConfirmBtn}
        </Button>
      </div>
    </Dialog>
  )
}
