import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Download, FileText, Pencil, Trash2 } from 'lucide-react'
import { Land } from '@/components/corbel/CorbelPrimitives'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useDiagnosticSessions } from '@/features/diagnostics/hooks'
import {
  useMaintenanceRecords,
  useMaintenanceSchedules,
} from '@/features/maintenance/hooks'
import { useObdSessions } from '@/features/obd/hooks'
import { useOdometerReadings } from '@/features/odometer/hooks'
import { OdometerHistoryCard } from '@/features/odometer/OdometerHistoryCard'
import { getLatestOdometerReading } from '@/features/odometer/validation'
import { usePartPurchases } from '@/features/part-purchases/hooks'
import { useLanguage } from '@/features/preferences/useLanguage'
import { useUserProfile } from '@/features/settings/hooks'
import { DeleteVehicleDialog } from '@/features/vehicles/DeleteVehicleDialog'
import { useDeleteVehicle, useUpdateVehicle } from '@/features/vehicles/hooks'
import type { VehicleFormValues } from '@/features/vehicles/schemas'
import { useActiveVehicle } from '@/features/vehicles/useActiveVehicle'
import { VehicleFormDialog } from '@/features/vehicles/VehicleFormDialog'
import {
  buildUnifiedExpenses,
  calculateMaintenanceExpenses,
  calculateUnifiedExpenses,
} from '@/lib/expense-engine'
import { buildVehicleDossierHtml, buildVehicleDossierJson } from '@/lib/export/dossier'
import {
  formatDate,
  formatVehicleSubtitle,
  formatVehicleTitle,
  getTodayIsoDate,
} from '@/lib/format'
import { evaluateVehicleSchedules } from '@/lib/maintenance-engine'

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
  const targetVehicleId = vehicle?.id ?? null

  const { data: profile } = useUserProfile()
  const { data: readings = [] } = useOdometerReadings(targetVehicleId)
  const { data: schedules = [] } = useMaintenanceSchedules(targetVehicleId)
  const { data: records = [] } = useMaintenanceRecords(targetVehicleId)
  const { data: partPurchases = [] } = usePartPurchases(targetVehicleId)
  const { data: obdSessions = [] } = useObdSessions(targetVehicleId)
  const { data: diagnosticSessions = [] } = useDiagnosticSessions(targetVehicleId)

  const latestReading = getLatestOdometerReading(readings)
  const defaultCurrency = profile?.defaultCurrency ?? 'USD'

  const evaluation = useMemo(
    () =>
      evaluateVehicleSchedules(schedules, records, latestReading?.odometerKm ?? null, {
        defaultDueSoonKm: profile?.defaultDueSoonKm,
        defaultDueSoonDays: profile?.defaultDueSoonDays,
      }),
    [schedules, records, latestReading, profile],
  )

  const expenseReport = useMemo(
    () => calculateMaintenanceExpenses(records, defaultCurrency),
    [records, defaultCurrency],
  )

  const unifiedExpenseReport = useMemo(
    () =>
      calculateUnifiedExpenses(
        buildUnifiedExpenses(records, partPurchases),
        defaultCurrency,
      ),
    [records, partPurchases, defaultCurrency],
  )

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

  const downloadFile = (content: string, mimeType: string, extension: string) => {
    const slug = formatVehicleTitle(vehicle)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    const blob = new Blob([content], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `autosense-${slug || 'vehicle'}-${getTodayIsoDate()}.${extension}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const handleExportHtmlDossier = () => {
    const html = buildVehicleDossierHtml({
      vehicle,
      readings,
      evaluatedSchedules: evaluation.items,
      records,
      partPurchases,
      expenseReport,
      unifiedExpenseReport,
      obdSessions,
      diagnosticSessions,
      language,
    })
    downloadFile(html, 'text/html;charset=utf-8', 'html')
  }

  const handleExportJsonBackup = () => {
    const json = buildVehicleDossierJson({
      vehicle,
      readings,
      evaluatedSchedules: evaluation.items,
      records,
      partPurchases,
      expenseReport,
      unifiedExpenseReport,
      obdSessions,
      diagnosticSessions,
      language,
    })
    downloadFile(json, 'application/json;charset=utf-8', 'json')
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

      <Land i={0} as="div">
        <Card>
          <CardHeader>
            <CardTitle>{t.garage.specsTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3.5 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg bg-muted/35 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{t.garage.make}</dt>
                <dd className="mt-0.5 font-medium">{vehicle.make}</dd>
              </div>
              <div className="rounded-lg bg-muted/35 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{t.garage.model}</dt>
                <dd className="mt-0.5 font-medium">{vehicle.model}</dd>
              </div>
              <div className="rounded-lg bg-muted/35 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{t.garage.modelYear}</dt>
                <dd className="mt-0.5 font-medium tabular-nums">{vehicle.modelYear ?? '—'}</dd>
              </div>
              <div className="rounded-lg bg-muted/35 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{t.garage.variant}</dt>
                <dd className="mt-0.5 font-medium">{vehicle.variant ?? '—'}</dd>
              </div>
              <div className="rounded-lg bg-muted/35 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{t.garage.engine}</dt>
                <dd className="mt-0.5 font-medium">{vehicle.engine ?? '—'}</dd>
              </div>
              <div className="rounded-lg bg-muted/35 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{t.garage.transmission}</dt>
                <dd className="mt-0.5 font-medium">{vehicle.transmission ?? '—'}</dd>
              </div>
              <div className="rounded-lg bg-muted/35 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{t.garage.fuelType}</dt>
                <dd className="mt-0.5 font-medium">{vehicle.fuelType ?? '—'}</dd>
              </div>
              <div className="rounded-lg bg-muted/35 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{t.garage.licensePlate}</dt>
                <dd className="mt-0.5 font-medium tabular-nums">{vehicle.licensePlate ?? '—'}</dd>
              </div>
              <div className="rounded-lg bg-muted/35 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{t.garage.added}</dt>
                <dd className="mt-0.5 font-medium tabular-nums">
                  {formatDate(vehicle.createdAt, language)}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </Land>

      <Land i={1} as="div">
        <OdometerHistoryCard vehicleId={vehicle.id} />
      </Land>

      <Land i={2} as="div">
        <Card>
          <CardHeader>
            <CardTitle>{t.phase6.dossierTitle}</CardTitle>
            <CardDescription>{t.phase6.dossierDesc}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleExportHtmlDossier}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              {t.phase6.exportHtmlBtn}
            </Button>
            <Button variant="outline" onClick={handleExportJsonBackup}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t.phase6.exportJsonBtn}
            </Button>
          </CardContent>
        </Card>
      </Land>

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
