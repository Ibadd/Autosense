import { useState } from 'react'
import { Link } from 'react-router'
import { Car, Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { Land } from '@/components/corbel/CorbelPrimitives'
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
          {[1, 2, 3].map((item) => (
            <Card key={item} className="p-5">
              <div className="h-4 w-36 animate-pulse rounded bg-muted" />
              <div className="mt-2 h-3 w-24 animate-pulse rounded bg-muted/70" />
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="h-8 animate-pulse rounded bg-muted/50" />
                <div className="h-8 animate-pulse rounded bg-muted/50" />
                <div className="h-8 animate-pulse rounded bg-muted/50" />
                <div className="h-8 animate-pulse rounded bg-muted/50" />
              </div>
            </Card>
          ))}
        </div>
      ) : vehicles.length === 0 ? (
        <Land i={0} as="div">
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
        </Land>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {vehicles.map((vehicle, index) => {
            const isActive = vehicle.id === activeVehicleId
            const subtitle = formatVehicleSubtitle(vehicle)

            return (
              <Land key={vehicle.id} i={index} as="div" className="h-full">
                <Card className="flex h-full flex-col justify-between hover:border-border">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate">{formatVehicleTitle(vehicle)}</CardTitle>
                      {subtitle ? (
                        <CardDescription className="mt-1 truncate tabular-nums">
                          {subtitle}
                        </CardDescription>
                      ) : null}
                    </div>
                    {isActive ? <Badge variant="ok">{t.common.active}</Badge> : null}
                  </div>
                </CardHeader>

                <CardContent>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg bg-muted/35 p-3 text-xs">
                    <div>
                      <dt className="text-muted-foreground">{t.garage.engine}</dt>
                      <dd className="mt-0.5 truncate font-medium text-foreground">
                        {vehicle.engine ?? '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t.garage.transmission}</dt>
                      <dd className="mt-0.5 truncate font-medium text-foreground">
                        {vehicle.transmission ?? '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t.garage.fuel}</dt>
                      <dd className="mt-0.5 truncate font-medium text-foreground">
                        {vehicle.fuelType ?? '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t.garage.plate}</dt>
                      <dd className="mt-0.5 truncate font-medium text-foreground tabular-nums">
                        {vehicle.licensePlate ?? '—'}
                      </dd>
                    </div>
                  </dl>
                </CardContent>

                <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4">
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
              </Land>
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
