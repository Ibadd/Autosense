import { useState } from 'react'
import { Link } from 'react-router'
import { Car, Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { EmptyState } from '@/components/layout/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/features/preferences/useLanguage'
import { DeleteVehicleDialog } from '@/features/vehicles/DeleteVehicleDialog'
import {
  useCreateVehicle,
  useDeleteVehicle,
  useUpdateVehicle,
} from '@/features/vehicles/hooks'
import type { VehicleFormValues } from '@/features/vehicles/schemas'
import { useActiveVehicle } from '@/features/vehicles/useActiveVehicle'
import { VehicleFormDialog } from '@/features/vehicles/VehicleFormDialog'
import { formatVehicleSubtitle, formatVehicleTitle } from '@/lib/format'
import type { Vehicle } from '@/types/domain'

export function GaragePage() {
  const { vehicles, activeVehicleId, setActiveVehicleId, isLoading, error } = useActiveVehicle()
  const { t } = useLanguage()
  const createVehicle = useCreateVehicle()
  const updateVehicle = useUpdateVehicle()
  const deleteVehicle = useDeleteVehicle()

  const [formOpen, setFormOpen] = useState(false)
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null)
  const [deletingVehicle, setDeletingVehicle] = useState<Vehicle | null>(null)

  const openAdd = () => {
    setEditingVehicle(null)
    setFormOpen(true)
  }

  const openEdit = (vehicle: Vehicle) => {
    setEditingVehicle(vehicle)
    setFormOpen(true)
  }

  const handleSave = async (values: VehicleFormValues) => {
    if (editingVehicle) {
      await updateVehicle.mutateAsync({ vehicleId: editingVehicle.id, values })
    } else {
      const created = await createVehicle.mutateAsync(values)
      setActiveVehicleId(created.id)
    }
  }

  const handleDelete = async (vehicleId: string) => {
    await deleteVehicle.mutateAsync(vehicleId)
    if (activeVehicleId === vehicleId) {
      setActiveVehicleId(null)
    }
  }

  return (
    <div>
      <PageHeader
        title={t.garage.title}
        description={t.garage.desc}
        actions={
          <Button onClick={openAdd}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.garage.addVehicle}
          </Button>
        }
      />

      {error ? (
        <Alert variant="destructive" className="mb-6">
          {error.message}
        </Alert>
      ) : null}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2].map((item) => (
            <Card key={item} className="h-44 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : vehicles.length === 0 ? (
        <EmptyState
          icon={<Car className="h-6 w-6" aria-hidden="true" />}
          title={t.garage.emptyTitle}
          description={t.garage.emptyDesc}
          action={
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t.garage.addFirstVehicle}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {vehicles.map((vehicle) => {
            const isActive = vehicle.id === activeVehicleId
            const subtitle = formatVehicleSubtitle(vehicle)

            return (
              <Card key={vehicle.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle>{formatVehicleTitle(vehicle)}</CardTitle>
                      {subtitle ? <CardDescription className="mt-1">{subtitle}</CardDescription> : null}
                    </div>
                    {isActive ? <Badge variant="ok">{t.common.active}</Badge> : null}
                  </div>
                </CardHeader>

                <CardContent>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div>
                      <dt className="text-muted-foreground">{t.garage.engine}</dt>
                      <dd className="font-medium text-foreground">{vehicle.engine ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t.garage.transmission}</dt>
                      <dd className="font-medium text-foreground">
                        {vehicle.transmission ?? '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t.garage.fuel}</dt>
                      <dd className="font-medium text-foreground">{vehicle.fuelType ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t.garage.plate}</dt>
                      <dd className="font-medium text-foreground">
                        {vehicle.licensePlate ?? '—'}
                      </dd>
                    </div>
                  </dl>
                </CardContent>

                <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                  <div className="flex items-center gap-2">
                    {!isActive ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setActiveVehicleId(vehicle.id)}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.garage.setActive}
                      </Button>
                    ) : null}
                    <Link to={`/garage/${vehicle.id}`}>
                      <Button variant="outline" size="sm">
                        {t.common.details}
                      </Button>
                    </Link>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`${t.common.edit} ${formatVehicleTitle(vehicle)}`}
                      onClick={() => openEdit(vehicle)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`${t.common.delete} ${formatVehicleTitle(vehicle)}`}
                      onClick={() => setDeletingVehicle(vehicle)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            )
          })}
        </div>
      )}

      <VehicleFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        vehicle={editingVehicle}
        onSubmit={handleSave}
      />

      <DeleteVehicleDialog
        vehicle={deletingVehicle}
        onClose={() => setDeletingVehicle(null)}
        onConfirm={handleDelete}
      />
    </div>
  )
}
