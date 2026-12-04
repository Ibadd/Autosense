import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { OdometerHistoryCard } from '@/features/odometer/OdometerHistoryCard'
import { useLanguage } from '@/features/preferences/useLanguage'
import { DeleteVehicleDialog } from '@/features/vehicles/DeleteVehicleDialog'
import { useDeleteVehicle, useUpdateVehicle } from '@/features/vehicles/hooks'
import type { VehicleFormValues } from '@/features/vehicles/schemas'
import { useActiveVehicle } from '@/features/vehicles/useActiveVehicle'
import { VehicleFormDialog } from '@/features/vehicles/VehicleFormDialog'
import { formatDate, formatVehicleSubtitle, formatVehicleTitle } from '@/lib/format'

export function VehicleDetailPage() {
  const { vehicleId } = useParams<{ vehicleId: string }>()
  const navigate = useNavigate()
  const { vehicles, activeVehicleId, setActiveVehicleId, isLoading, error } = useActiveVehicle()
  const { language, t } = useLanguage()
  const updateVehicle = useUpdateVehicle()
  const deleteVehicle = useDeleteVehicle()

  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const vehicle = vehicles.find((item) => item.id === vehicleId) ?? null

  if (isLoading) {
    return <p className="py-10 text-sm text-muted-foreground">{t.garage.loadingVehicle}</p>
  }

  if (error) {
    return <Alert variant="destructive">{error.message}</Alert>
  }

  if (!vehicle) {
    return (
      <div className="space-y-4">
        <Alert variant="warning">{t.garage.notFound}</Alert>
        <Link to="/garage">
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t.garage.backToGarage}
          </Button>
        </Link>
      </div>
    )
  }

  const isActive = vehicle.id === activeVehicleId
  const subtitle = formatVehicleSubtitle(vehicle)

  const handleUpdate = async (values: VehicleFormValues) => {
    await updateVehicle.mutateAsync({ vehicleId: vehicle.id, values })
  }

  const handleDelete = async (id: string) => {
    await deleteVehicle.mutateAsync(id)
    if (activeVehicleId === id) {
      setActiveVehicleId(null)
    }
    navigate('/garage', { replace: true })
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/garage"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t.garage.backToGarage}
        </Link>
      </div>

      <PageHeader
        title={formatVehicleTitle(vehicle)}
        description={subtitle || t.garage.profileSubtitle}
        actions={
          <>
            {!isActive ? (
              <Button variant="secondary" onClick={() => setActiveVehicleId(vehicle.id)}>
                {t.garage.setAsActive}
              </Button>
            ) : (
              <Badge variant="ok">{t.common.activeVehicle}</Badge>
            )}
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t.common.edit}
            </Button>
            <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t.common.delete}
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>{t.garage.specsTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">{t.garage.make}</dt>
              <dd className="mt-0.5 font-medium">{vehicle.make}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t.garage.model}</dt>
              <dd className="mt-0.5 font-medium">{vehicle.model}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t.garage.modelYear}</dt>
              <dd className="mt-0.5 font-medium">{vehicle.modelYear ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t.garage.variant}</dt>
              <dd className="mt-0.5 font-medium">{vehicle.variant ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t.garage.engine}</dt>
              <dd className="mt-0.5 font-medium">{vehicle.engine ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t.garage.transmission}</dt>
              <dd className="mt-0.5 font-medium">{vehicle.transmission ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t.garage.fuelType}</dt>
              <dd className="mt-0.5 font-medium">{vehicle.fuelType ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t.garage.licensePlate}</dt>
              <dd className="mt-0.5 font-medium">{vehicle.licensePlate ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t.garage.added}</dt>
              <dd className="mt-0.5 font-medium">{formatDate(vehicle.createdAt, language)}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <OdometerHistoryCard vehicleId={vehicle.id} />

      <VehicleFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        vehicle={vehicle}
        onSubmit={handleUpdate}
      />

      <DeleteVehicleDialog
        vehicle={deleteOpen ? vehicle : null}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </div>
  )
}
