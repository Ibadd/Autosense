import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  AlertTriangle,
  CalendarClock,
  Car,
  CheckCircle2,
  Gauge,
  Plus,
  Receipt,
  RefreshCw,
  Sparkles,
  Wrench,
} from 'lucide-react'
import { EmptyState } from '@/components/layout/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { SmartServiceEntryDialog } from '@/features/ai/SmartServiceEntryDialog'
import { MaintenanceStatusChart } from '@/features/dashboard/MaintenanceStatusChart'
import { OdometerTrendChart } from '@/features/dashboard/OdometerTrendChart'
import { MonthlySpendChart } from '@/features/expenses/ExpenseCharts'
import {
  useCreateMaintenanceRecord,
  useMaintenanceRecords,
  useMaintenanceSchedules,
} from '@/features/maintenance/hooks'
import { RecordFormDialog } from '@/features/maintenance/RecordFormDialog'
import type { MaintenanceRecordFormValues } from '@/features/maintenance/schemas'
import { StatusBadge } from '@/features/maintenance/StatusBadge'
import {
  useCreateOdometerReading,
  useOdometerReadings,
} from '@/features/odometer/hooks'
import { OdometerFormDialog } from '@/features/odometer/OdometerFormDialog'
import { OdometerHistoryCard } from '@/features/odometer/OdometerHistoryCard'
import {
  getLatestOdometerReading,
  type OdometerFormValues,
} from '@/features/odometer/validation'
import { usePartPurchases } from '@/features/part-purchases/hooks'
import { useLanguage } from '@/features/preferences/useLanguage'
import { useUserProfile } from '@/features/settings/hooks'
import { useCreateVehicle } from '@/features/vehicles/hooks'
import type { VehicleFormValues } from '@/features/vehicles/schemas'
import { useActiveVehicle } from '@/features/vehicles/useActiveVehicle'
import { VehicleFormDialog } from '@/features/vehicles/VehicleFormDialog'
import { getErrorMessage } from '@/lib/errors'
import { buildUnifiedExpenses, calculateUnifiedExpenses } from '@/lib/expense-engine'
import {
  formatCurrency,
  formatDate,
  formatOdometer,
  formatVehicleSubtitle,
  formatVehicleTitle,
} from '@/lib/format'
import { evaluateVehicleSchedules } from '@/lib/maintenance-engine'
import type { MaintenanceSchedule } from '@/types/domain'

export function DashboardPage() {
  const { activeVehicle, setActiveVehicleId, isLoading, error } = useActiveVehicle()
  const { data: profile } = useUserProfile()
  const { language, t } = useLanguage()
  const vehicleId = activeVehicle?.id ?? null

  const createVehicle = useCreateVehicle()
  const readingsQuery = useOdometerReadings(vehicleId)
  const schedulesQuery = useMaintenanceSchedules(vehicleId)
  const recordsQuery = useMaintenanceRecords(vehicleId)
  const partPurchasesQuery = usePartPurchases(vehicleId)
  const readings = useMemo(() => readingsQuery.data ?? [], [readingsQuery.data])
  const schedules = useMemo(() => schedulesQuery.data ?? [], [schedulesQuery.data])
  const records = useMemo(() => recordsQuery.data ?? [], [recordsQuery.data])
  const partPurchases = useMemo(() => partPurchasesQuery.data ?? [], [partPurchasesQuery.data])
  const createOdometer = useCreateOdometerReading(vehicleId ?? '')
  const createRecord = useCreateMaintenanceRecord(vehicleId ?? '')

  const [addVehicleOpen, setAddVehicleOpen] = useState(false)
  const [odometerModalOpen, setOdometerModalOpen] = useState(false)
  const [recordDialogOpen, setRecordDialogOpen] = useState(false)
  const [smartEntryOpen, setSmartEntryOpen] = useState(false)
  const [presetSchedule, setPresetSchedule] = useState<MaintenanceSchedule | null>(null)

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
    () =>
      calculateUnifiedExpenses(
        buildUnifiedExpenses(records, partPurchases),
        defaultCurrency,
      ),
    [records, partPurchases, defaultCurrency],
  )

  const priorityItems = useMemo(
    () =>
      evaluation.items.filter(
        (item) =>
          item.status === 'overdue' ||
          item.status === 'due' ||
          item.status === 'due_soon' ||
          item.status === 'unknown',
      ),
    [evaluation.items],
  )

  const recentRecords = useMemo(() => records.slice(0, 5), [records])

  const dataError =
    readingsQuery.error ?? schedulesQuery.error ?? recordsQuery.error ?? partPurchasesQuery.error
  const retryAll = () => {
    void readingsQuery.refetch()
    void schedulesQuery.refetch()
    void recordsQuery.refetch()
    void partPurchasesQuery.refetch()
  }

  const handleAddVehicle = async (values: VehicleFormValues) => {
    const created = await createVehicle.mutateAsync(values)
    setActiveVehicleId(created.id)
  }

  const handleAddOdometer = async (values: OdometerFormValues) => {
    await createOdometer.mutateAsync(values)
  }

  const handleLogService = async (payload: {
    values: MaintenanceRecordFormValues
    receiptFile: File | null
    removeExistingReceipt: boolean
  }) => {
    await createRecord.mutateAsync({
      values: payload.values,
      receiptFile: payload.receiptFile,
    })
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title={t.dashboard.title} description={t.dashboard.loadingDesc} />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="p-5">
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-24 animate-pulse rounded bg-muted" />
                <div className="h-8 w-8 animate-pulse rounded-lg bg-muted" />
              </div>
              <div className="mt-3 h-7 w-32 animate-pulse rounded bg-muted" />
              <div className="mt-2 h-3 w-36 animate-pulse rounded bg-muted/70" />
            </Card>
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <div className="h-4 w-40 animate-pulse rounded bg-muted" />
            <div className="mt-2 h-3 w-56 animate-pulse rounded bg-muted/70" />
            <div className="mt-6 h-44 animate-pulse rounded-lg bg-muted/50" />
          </Card>
          <Card className="p-5">
            <div className="h-4 w-40 animate-pulse rounded bg-muted" />
            <div className="mt-2 h-3 w-56 animate-pulse rounded bg-muted/70" />
            <div className="mt-6 h-44 animate-pulse rounded-lg bg-muted/50" />
          </Card>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div>
        <PageHeader title={t.dashboard.title} description={t.dashboard.desc} />
        <Alert variant="destructive">{error.message}</Alert>
      </div>
    )
  }

  if (!activeVehicle) {
    return (
      <div>
        <PageHeader
          title={t.dashboard.title}
          description={t.dashboard.desc}
          actions={
            <Button onClick={() => setAddVehicleOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t.dashboard.addVehicle}
            </Button>
          }
        />

        <EmptyState
          icon={<Car className="h-6 w-6" aria-hidden="true" />}
          title={t.dashboard.noVehiclesTitle}
          description={t.dashboard.noVehiclesDesc}
          action={
            <Button onClick={() => setAddVehicleOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t.dashboard.addFirstVehicle}
            </Button>
          }
        />

        <VehicleFormDialog
          open={addVehicleOpen}
          onClose={() => setAddVehicleOpen(false)}
          onSubmit={handleAddVehicle}
        />
      </div>
    )
  }

  const subtitle = formatVehicleSubtitle(activeVehicle)
  const upcomingCount = evaluation.counts.dueSoon + evaluation.counts.due
  const primaryCurrency = expenseReport.currencies[0] ?? null
  const primaryExpense = primaryCurrency ? expenseReport.byCurrency[primaryCurrency] : null

  return (
    <div className="space-y-6">
      <PageHeader
        title={formatVehicleTitle(activeVehicle)}
        description={
          subtitle
            ? `${subtitle}${activeVehicle.licensePlate ? ` · ${activeVehicle.licensePlate}` : ''}`
            : t.dashboard.activeVehicleOverview
        }
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Button
              variant="outline"
              className="w-full px-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
              onClick={() => setOdometerModalOpen(true)}
            >
              <Gauge className="h-4 w-4" aria-hidden="true" />
              {t.dashboard.updateOdometer}
            </Button>
            <Button
              variant="outline"
              className="w-full px-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
              onClick={() => setSmartEntryOpen(true)}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {t.ai.smartEntryBtn}
            </Button>
            <Button
              className="col-span-2 w-full px-2.5 text-xs sm:col-span-1 sm:w-auto sm:px-4 sm:text-sm"
              onClick={() => {
                setPresetSchedule(null)
                setRecordDialogOpen(true)
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t.dashboard.logService}
            </Button>
          </div>
        }
      />

      {dataError ? (
        <Alert
          variant="destructive"
          className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{getErrorMessage(dataError, 'Failed to load dashboard data.')}</span>
          <Button variant="outline" size="sm" onClick={retryAll}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.common.retry}
          </Button>
        </Alert>
      ) : null}

      <section
        aria-label="Vehicle summary metrics"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <Card className="hover:border-border">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {t.dashboard.currentOdometer}
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/80 text-muted-foreground">
              <Gauge className="h-4 w-4" aria-hidden="true" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatOdometer(latestReading?.odometerKm, language)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {latestReading
                ? `${t.dashboard.updatedOn} ${formatDate(latestReading.readingDate, language)}`
                : t.dashboard.logReadingHint}
            </p>
          </CardContent>
        </Card>

        <Card className="hover:border-border">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {t.dashboard.upcomingMaintenance}
            </CardTitle>
            <div
              className={
                upcomingCount > 0
                  ? 'flex h-8 w-8 items-center justify-center rounded-lg bg-status-soon text-status-soon-foreground'
                  : 'flex h-8 w-8 items-center justify-center rounded-lg bg-muted/80 text-muted-foreground'
              }
            >
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tracking-tight tabular-nums">
              {upcomingCount}
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {evaluation.counts.due} {t.dashboard.dueCountSuffix} · {evaluation.counts.dueSoon}{' '}
              {t.dashboard.dueSoonCountSuffix}
            </p>
          </CardContent>
        </Card>

        <Card className="hover:border-border">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {t.dashboard.overdueItems}
            </CardTitle>
            <div
              className={
                evaluation.counts.overdue > 0
                  ? 'flex h-8 w-8 items-center justify-center rounded-lg bg-status-overdue text-status-overdue-foreground'
                  : 'flex h-8 w-8 items-center justify-center rounded-lg bg-status-ok text-status-ok-foreground'
              }
            >
              {evaluation.counts.overdue > 0 ? (
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div
              className={
                evaluation.counts.overdue > 0
                  ? 'text-2xl font-semibold tracking-tight text-status-overdue-foreground tabular-nums'
                  : 'text-2xl font-semibold tracking-tight tabular-nums'
              }
            >
              {evaluation.counts.overdue}
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {evaluation.counts.upToDate} {t.dashboard.upToDateSuffix} ·{' '}
              {evaluation.counts.unknown} {t.dashboard.unknownSuffix}
            </p>
          </CardContent>
        </Card>

        <Card className="hover:border-border">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {t.dashboard.maintenanceSpend}
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/80 text-muted-foreground">
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="truncate text-2xl font-semibold tracking-tight tabular-nums">
              {primaryExpense
                ? formatCurrency(primaryExpense.totalAmount, primaryExpense.currencyCode, language)
                : '—'}
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {primaryExpense
                ? `${primaryExpense.recordCount} ${primaryExpense.recordCount === 1 ? t.dashboard.recordSingular : t.dashboard.recordPlural}${expenseReport.currencies.length > 1 ? ` · +${expenseReport.currencies.length - 1} ${t.dashboard.otherCurrency}` : ''}`
                : t.dashboard.noCostsYet}
            </p>
          </CardContent>
        </Card>
      </section>

      <section
        aria-label="Vehicle maintenance charts"
        className="grid gap-6 lg:grid-cols-2"
      >
        <MaintenanceStatusChart counts={evaluation.counts} />
        <OdometerTrendChart readings={readings} />
      </section>

      {primaryExpense && primaryExpense.monthlyTotals.length > 0 ? (
        <MonthlySpendChart
          monthlyTotals={primaryExpense.monthlyTotals}
          currencyCode={primaryExpense.currencyCode}
          title={`${t.dashboard.monthlySpendChartTitle} (${primaryExpense.currencyCode})`}
          description={t.dashboard.monthlySpendChartDesc}
          maxMonths={6}
          action={
            <Link to="/expenses">
              <Button variant="outline" size="sm">
                {t.dashboard.viewExpenses}
              </Button>
            </Link>
          }
        />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>{t.dashboard.maintenanceOverview}</CardTitle>
              <CardDescription>{t.dashboard.maintenanceOverviewDesc}</CardDescription>
            </div>
            <Link to="/maintenance">
              <Button variant="outline" size="sm">
                {t.dashboard.viewAll} ({schedules.length})
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {schedules.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-border px-4 py-8 text-center">
                <Wrench className="mb-2 h-6 w-6 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">
                  {t.dashboard.noSchedulesTitle}
                </p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  {t.dashboard.noSchedulesDesc}
                </p>
                <Link to="/maintenance" className="mt-4">
                  <Button size="sm" variant="secondary">
                    {t.dashboard.configureSchedules}
                  </Button>
                </Link>
              </div>
            ) : priorityItems.length === 0 ? (
              <div className="flex items-center gap-3 rounded-md bg-status-ok px-4 py-3 text-sm text-status-ok-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.dashboard.allUpToDate}</span>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {priorityItems.slice(0, 6).map((item) => (
                  <div
                    key={item.schedule.id}
                    className="flex flex-col gap-2 py-3 transition-colors duration-150 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-foreground">
                          {item.schedule.itemName}
                        </span>
                        <StatusBadge status={item.status} />
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {item.mileage.nextDueOdometerKm !== null
                          ? `${t.dashboard.mileageDue} ${formatOdometer(item.mileage.nextDueOdometerKm, language)}`
                          : null}
                        {item.mileage.nextDueOdometerKm !== null && item.time.nextDueDate
                          ? ' · '
                          : null}
                        {item.time.nextDueDate
                          ? `${t.dashboard.dateDue} ${formatDate(item.time.nextDueDate, language)}`
                          : null}
                        {item.missingDataReasons.length > 0
                          ? ` ${item.missingDataReasons[0]}`
                          : null}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="self-start sm:self-auto"
                      onClick={() => {
                        setPresetSchedule(item.schedule)
                        setRecordDialogOpen(true)
                      }}
                    >
                      {t.dashboard.logService}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>{t.dashboard.recentService}</CardTitle>
              <CardDescription>{t.dashboard.recentServiceDesc}</CardDescription>
            </div>
            <Link to="/maintenance">
              <Button variant="ghost" size="sm">
                {t.common.all}
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {recentRecords.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">{t.dashboard.noServiceYet}</p>
            ) : (
              <ul className="divide-y divide-border/60 text-sm">
                {recentRecords.map((record) => (
                  <li key={record.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{record.title}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatDate(record.serviceDate, language)}
                          {record.odometerKm !== null
                            ? ` · ${formatOdometer(record.odometerKm, language)}`
                            : ''}
                        </p>
                      </div>
                      {record.costAmount !== null ? (
                        <Badge variant="secondary" className="shrink-0 tabular-nums">
                          {formatCurrency(
                            record.costAmount,
                            record.currencyCode ?? defaultCurrency,
                            language,
                          )}
                        </Badge>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <OdometerHistoryCard vehicleId={activeVehicle.id} limit={5} />

      <OdometerFormDialog
        open={odometerModalOpen}
        onClose={() => setOdometerModalOpen(false)}
        existingReadings={readings}
        onSubmit={handleAddOdometer}
      />

      <RecordFormDialog
        open={recordDialogOpen}
        onClose={() => setRecordDialogOpen(false)}
        schedules={schedules}
        existingReadings={readings}
        defaultCurrency={defaultCurrency}
        presetSchedule={presetSchedule}
        onSubmit={handleLogService}
      />

      <SmartServiceEntryDialog
        open={smartEntryOpen}
        onClose={() => setSmartEntryOpen(false)}
        schedules={schedules}
        existingReadings={readings}
        defaultCurrency={defaultCurrency}
        onConfirmSave={handleLogService}
      />
    </div>
  )
}
