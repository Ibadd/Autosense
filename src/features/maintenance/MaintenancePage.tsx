import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  AlertCircle,
  Car,
  CheckCircle2,
  ExternalLink,
  FileText,
  LayoutTemplate,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react'
import { EmptyState } from '@/components/layout/EmptyState'
import { Land, Segmented } from '@/components/corbel/CorbelPrimitives'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { ReceiptExtractionDialog } from '@/features/ai/ReceiptExtractionDialog'
import { SmartServiceEntryDialog } from '@/features/ai/SmartServiceEntryDialog'
import { TemplatesDialog } from '@/features/templates/TemplatesDialog'
import { getReceiptSignedUrl } from '@/features/maintenance/api'
import { MAINTENANCE_CATEGORIES } from '@/features/maintenance/constants'
import {
  useCreateMaintenanceRecord,
  useCreateMaintenanceSchedule,
  useDeleteMaintenanceRecord,
  useDeleteMaintenanceSchedule,
  useMaintenanceRecords,
  useMaintenanceSchedules,
  useToggleMaintenanceSchedule,
  useUpdateMaintenanceRecord,
  useUpdateMaintenanceSchedule,
} from '@/features/maintenance/hooks'
import { RecordFormDialog } from '@/features/maintenance/RecordFormDialog'
import { ScheduleFormDialog } from '@/features/maintenance/ScheduleFormDialog'
import type {
  MaintenanceRecordFormValues,
  MaintenanceScheduleFormValues,
} from '@/features/maintenance/schemas'
import { StatusBadge } from '@/features/maintenance/StatusBadge'
import { useOdometerReadings } from '@/features/odometer/hooks'
import { getLatestOdometerReading } from '@/features/odometer/validation'
import { useLanguage } from '@/features/preferences/useLanguage'
import { PendingSyncBadge } from '@/features/pwa/PendingSyncBadge'
import { usePwa } from '@/features/pwa/usePwa'
import { useUserProfile } from '@/features/settings/hooks'
import { useActiveVehicle } from '@/features/vehicles/useActiveVehicle'
import {
  filterMaintenanceRecords,
  filterMaintenanceSchedules,
  type RecordCompletionFilter,
  type RecordReceiptFilter,
  type RecordSortOrder,
  type ScheduleStatusFilter,
} from '@/lib/analytics'
import { getErrorMessage } from '@/lib/errors'
import {
  formatCurrency,
  formatDate,
  formatOdometer,
  formatVehicleTitle,
} from '@/lib/format'
import { evaluateVehicleSchedules } from '@/lib/maintenance-engine'
import type { MaintenanceRecord, MaintenanceSchedule } from '@/types/domain'

type ActiveTab = 'schedules' | 'history'

export function MaintenancePage() {
  const { activeVehicle } = useActiveVehicle()
  const { data: profile } = useUserProfile()
  const { language, t } = useLanguage()
  const { discardQueuedItem } = usePwa()
  const vehicleId = activeVehicle?.id ?? null

  const schedulesQuery = useMaintenanceSchedules(vehicleId)
  const recordsQuery = useMaintenanceRecords(vehicleId)
  const schedules = useMemo(() => schedulesQuery.data ?? [], [schedulesQuery.data])
  const records = useMemo(() => recordsQuery.data ?? [], [recordsQuery.data])
  const { isLoading: schedulesLoading, error: schedulesError } = schedulesQuery
  const { isLoading: recordsLoading, error: recordsError } = recordsQuery
  const { data: readings = [] } = useOdometerReadings(vehicleId)

  const createSchedule = useCreateMaintenanceSchedule(vehicleId ?? '')
  const updateSchedule = useUpdateMaintenanceSchedule(vehicleId ?? '')
  const toggleSchedule = useToggleMaintenanceSchedule(vehicleId ?? '')
  const deleteSchedule = useDeleteMaintenanceSchedule(vehicleId ?? '')

  const createRecord = useCreateMaintenanceRecord(vehicleId ?? '')
  const updateRecord = useUpdateMaintenanceRecord(vehicleId ?? '')
  const deleteRecord = useDeleteMaintenanceRecord(vehicleId ?? '')

  const [tab, setTab] = useState<ActiveTab>('schedules')

  // Schedule filters
  const [scheduleFilter, setScheduleFilter] = useState<ScheduleStatusFilter>('all')
  const [scheduleSearch, setScheduleSearch] = useState('')
  const [scheduleCategory, setScheduleCategory] = useState('')

  // History filters
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [completionFilter, setCompletionFilter] = useState<RecordCompletionFilter>('all')
  const [receiptFilter, setReceiptFilter] = useState<RecordReceiptFilter>('all')
  const [sortBy, setSortBy] = useState<RecordSortOrder>('date_desc')

  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false)
  const [editingSchedule, setEditingSchedule] = useState<MaintenanceSchedule | null>(null)
  const [deletingSchedule, setDeletingSchedule] = useState<MaintenanceSchedule | null>(null)

  const [recordDialogOpen, setRecordDialogOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<MaintenanceRecord | null>(null)
  const [presetSchedule, setPresetSchedule] = useState<MaintenanceSchedule | null>(null)
  const [deletingRecord, setDeletingRecord] = useState<MaintenanceRecord | null>(null)

  const [smartEntryOpen, setSmartEntryOpen] = useState(false)
  const [receiptExtractionOpen, setReceiptExtractionOpen] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)

  const [actionError, setActionError] = useState<string | null>(null)
  const [openingReceiptId, setOpeningReceiptId] = useState<string | null>(null)

  const latestReading = getLatestOdometerReading(readings)

  const formatRemainingKm = (remainingKm: number | null): string => {
    if (remainingKm === null) return '—'
    const numLocale = language === 'id' ? 'id-ID' : 'en-US'
    if (remainingKm < 0) {
      return `${new Intl.NumberFormat(numLocale).format(Math.abs(remainingKm))} ${t.maintenance.kmOverdue}`
    }
    if (remainingKm === 0) return t.maintenance.dueNow
    return `${new Intl.NumberFormat(numLocale).format(remainingKm)} ${t.maintenance.kmLeft}`
  }

  const formatRemainingDays = (remainingDays: number | null): string => {
    if (remainingDays === null) return '—'
    if (remainingDays < 0) {
      const abs = Math.abs(remainingDays)
      return `${abs} ${abs === 1 ? t.maintenance.daySingular : t.maintenance.dayPlural} ${t.maintenance.overdueWord}`
    }
    if (remainingDays === 0) return t.maintenance.dueToday
    return `${remainingDays} ${remainingDays === 1 ? t.maintenance.daySingular : t.maintenance.dayPlural} ${t.maintenance.left}`
  }

  const evaluation = useMemo(
    () =>
      evaluateVehicleSchedules(schedules, records, latestReading?.odometerKm ?? null, {
        defaultDueSoonKm: profile?.defaultDueSoonKm,
        defaultDueSoonDays: profile?.defaultDueSoonDays,
      }),
    [schedules, records, latestReading, profile],
  )

  const scheduleNameMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const schedule of schedules) {
      map.set(schedule.id, schedule.itemName)
    }
    return map
  }, [schedules])

  const filteredSchedules = useMemo(
    () =>
      filterMaintenanceSchedules(evaluation.items, {
        status: scheduleFilter,
        query: scheduleSearch,
        category: scheduleCategory,
      }),
    [evaluation.items, scheduleFilter, scheduleSearch, scheduleCategory],
  )

  const filteredRecords = useMemo(
    () =>
      filterMaintenanceRecords(records, {
        query: searchQuery,
        category: categoryFilter,
        dateFrom,
        dateTo,
        completion: completionFilter,
        receipt: receiptFilter,
        sortBy,
      }),
    [records, searchQuery, categoryFilter, dateFrom, dateTo, completionFilter, receiptFilter, sortBy],
  )

  const hasScheduleFilters =
    scheduleFilter !== 'all' || scheduleSearch.trim() !== '' || scheduleCategory !== ''
  const hasRecordFilters =
    searchQuery.trim() !== '' ||
    categoryFilter !== '' ||
    dateFrom !== '' ||
    dateTo !== '' ||
    completionFilter !== 'all' ||
    receiptFilter !== 'all' ||
    sortBy !== 'date_desc'

  const resetScheduleFilters = () => {
    setScheduleFilter('all')
    setScheduleSearch('')
    setScheduleCategory('')
  }

  const resetRecordFilters = () => {
    setSearchQuery('')
    setCategoryFilter('')
    setDateFrom('')
    setDateTo('')
    setCompletionFilter('all')
    setReceiptFilter('all')
    setSortBy('date_desc')
  }

  if (!activeVehicle) {
    return (
      <div>
        <PageHeader title={t.maintenance.title} description={t.maintenance.desc} />
        <Land i={0} as="div">
          <EmptyState
            icon={<Car className="h-6 w-6" aria-hidden="true" />}
            title={t.maintenance.selectVehicleFirst}
            description={t.maintenance.selectVehicleDesc}
            action={
              <Link to="/garage">
                <Button>{t.common.openGarage}</Button>
              </Link>
            }
          />
        </Land>
      </div>
    )
  }

  const handleSaveSchedule = async (values: MaintenanceScheduleFormValues) => {
    if (editingSchedule) {
      await updateSchedule.mutateAsync({ scheduleId: editingSchedule.id, values })
    } else {
      await createSchedule.mutateAsync(values)
    }
  }

  const handleDeleteSchedule = async () => {
    if (!deletingSchedule) return
    setActionError(null)
    try {
      await deleteSchedule.mutateAsync(deletingSchedule.id)
      setDeletingSchedule(null)
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to delete schedule.'))
    }
  }

  const handleSaveRecord = async (payload: {
    values: MaintenanceRecordFormValues
    receiptFile: File | null
    removeExistingReceipt: boolean
  }) => {
    if (editingRecord) {
      await updateRecord.mutateAsync({
        existingRecord: editingRecord,
        values: payload.values,
        receiptFile: payload.receiptFile,
        removeExistingReceipt: payload.removeExistingReceipt,
      })
    } else {
      await createRecord.mutateAsync({
        values: payload.values,
        receiptFile: payload.receiptFile,
      })
    }
  }

  const handleCreateRecordFromAi = async (payload: {
    values: MaintenanceRecordFormValues
    receiptFile: File | null
    removeExistingReceipt: boolean
  }) => {
    await createRecord.mutateAsync({
      values: payload.values,
      receiptFile: payload.receiptFile,
    })
  }

  const handleDeleteRecord = async () => {
    if (!deletingRecord) return
    setActionError(null)
    try {
      if (deletingRecord.offlineMutationId) {
        await discardQueuedItem(deletingRecord.offlineMutationId)
      } else {
        await deleteRecord.mutateAsync(deletingRecord)
      }
      setDeletingRecord(null)
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to delete record.'))
    }
  }

  const handleOpenReceipt = async (record: MaintenanceRecord) => {
    if (!record.receiptPath) return
    setActionError(null)
    setOpeningReceiptId(record.id)
    try {
      const url = await getReceiptSignedUrl(record.receiptPath)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to open receipt.'))
    } finally {
      setOpeningReceiptId(null)
    }
  }

  const openLogForSchedule = (schedule: MaintenanceSchedule) => {
    setEditingRecord(null)
    setPresetSchedule(schedule)
    setRecordDialogOpen(true)
  }

  const openNewRecord = () => {
    setEditingRecord(null)
    setPresetSchedule(null)
    setRecordDialogOpen(true)
  }

  const openNewSchedule = () => {
    setEditingSchedule(null)
    setScheduleDialogOpen(true)
  }

  const attentionCount =
    evaluation.counts.overdue + evaluation.counts.due + evaluation.counts.dueSoon

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.maintenance.title}
        description={`${formatVehicleTitle(activeVehicle)} · ${t.maintenance.currentOdometerPrefix} ${formatOdometer(latestReading?.odometerKm, language)}`}
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Button
              variant="outline"
              className="w-full px-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
              onClick={() => setSmartEntryOpen(true)}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {t.ai.smartEntryBtn}
            </Button>
            <Button
              variant="outline"
              className="w-full px-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
              onClick={() => setReceiptExtractionOpen(true)}
            >
              <ScanLine className="h-4 w-4" aria-hidden="true" />
              {t.ai.scanReceiptBtn}
            </Button>
            <Button
              variant="outline"
              className="w-full px-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
              onClick={() => setTemplatesOpen(true)}
            >
              <LayoutTemplate className="h-4 w-4" aria-hidden="true" />
              {t.phase6.templatesBtn}
            </Button>
            <Button
              variant="outline"
              className="w-full px-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
              onClick={openNewSchedule}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t.maintenance.addSchedule}
            </Button>
            <Button
              className="w-full px-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
              onClick={openNewRecord}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t.maintenance.logService}
            </Button>
          </div>
        }
      />

      {schedulesError || recordsError || actionError ? (
        <Alert
          variant="destructive"
          className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>
            {actionError ??
              getErrorMessage(schedulesError ?? recordsError, 'Failed to load maintenance data.')}
          </span>
          {schedulesError || recordsError ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void schedulesQuery.refetch()
                void recordsQuery.refetch()
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {t.common.retry}
            </Button>
          ) : null}
        </Alert>
      ) : null}

      <Land i={0} as="div">
        <Segmented
          tabs
          label={t.maintenance.title}
          layoutGroupId="maintenance-tab-seg"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'schedules', label: t.maintenance.schedulesTab, count: schedules.length },
            { id: 'history', label: t.maintenance.historyTab, count: records.length },
          ]}
        />
      </Land>

      {tab === 'schedules' ? (
        <div className="space-y-4">
          <Land i={1} as="div" className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['all', `${t.maintenance.filterAll} (${evaluation.counts.total})`],
                  ['attention', `${t.maintenance.filterAttention} (${attentionCount})`],
                  ['up_to_date', `${t.status.up_to_date} (${evaluation.counts.upToDate})`],
                  ['unknown', `${t.status.unknown} (${evaluation.counts.unknown})`],
                  ['inactive', `${t.status.inactive} (${evaluation.counts.inactive})`],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  variant={scheduleFilter === key ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => setScheduleFilter(key)}
                >
                  {label}
                </Button>
              ))}
            </div>

            {schedules.length > 0 ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    aria-label={t.maintenance.searchSchedulesPlaceholder}
                    className="pl-9"
                    placeholder={t.maintenance.searchSchedulesPlaceholder}
                    value={scheduleSearch}
                    onChange={(event) => setScheduleSearch(event.target.value)}
                  />
                </div>
                <Select
                  aria-label={t.maintenance.categoryLabel}
                  className="sm:w-48"
                  value={scheduleCategory}
                  onChange={(event) => setScheduleCategory(event.target.value)}
                >
                  <option value="">{t.maintenance.allCategories}</option>
                  {MAINTENANCE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </Select>
                {hasScheduleFilters ? (
                  <Button variant="ghost" size="sm" onClick={resetScheduleFilters}>
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.common.clearFilters}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </Land>

          {schedulesLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[1, 2].map((n) => (
                <Card key={n} className="h-44 animate-pulse bg-muted/40" />
              ))}
            </div>
          ) : schedules.length === 0 ? (
            <Land i={2} as="div">
              <EmptyState
                icon={<Wrench className="h-6 w-6" aria-hidden="true" />}
                title={t.maintenance.noSchedulesTitle}
                description={t.maintenance.noSchedulesDesc}
                action={
                  <Button onClick={openNewSchedule}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {t.maintenance.addFirstSchedule}
                  </Button>
                }
              />
            </Land>
          ) : filteredSchedules.length === 0 ? (
            <Land i={2} as="div">
              <Card>
                <CardContent className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground">
                  <span>{t.maintenance.noSchedulesMatch}</span>
                  {hasScheduleFilters ? (
                    <Button variant="outline" size="sm" onClick={resetScheduleFilters}>
                      {t.common.clearFilters}
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            </Land>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredSchedules.map((item, index) => {
                const { schedule, mileage, time, missingDataReasons } = item
                return (
                  <Land key={schedule.id} i={2 + index} as="div" className="h-full">
                    <Card className="flex h-full flex-col justify-between hover:border-border">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <CardTitle className="truncate">{schedule.itemName}</CardTitle>
                          <CardDescription className="mt-1">
                            {schedule.category ?? t.common.uncategorized}
                            {schedule.scheduleSourceNote
                              ? ` · ${schedule.scheduleSourceNote}`
                              : ''}
                          </CardDescription>
                        </div>
                        <StatusBadge status={item.status} />
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-1 gap-3 rounded-lg bg-muted/40 p-3 text-xs tabular-nums sm:grid-cols-2">
                        <div>
                          <p className="text-muted-foreground">{t.maintenance.mileageInterval}</p>
                          <p className="mt-0.5 font-medium text-foreground">
                            {mileage.intervalKm
                              ? `${t.maintenance.every} ${formatOdometer(mileage.intervalKm, language)}`
                              : t.maintenance.notSet}
                          </p>
                          {mileage.nextDueOdometerKm !== null ? (
                            <p className="mt-1 text-muted-foreground">
                              {t.maintenance.dueAt}{' '}
                              {formatOdometer(mileage.nextDueOdometerKm, language)} (
                              {formatRemainingKm(mileage.remainingKm)})
                            </p>
                          ) : null}
                        </div>

                        <div>
                          <p className="text-muted-foreground">{t.maintenance.timeInterval}</p>
                          <p className="mt-0.5 font-medium text-foreground">
                            {time.intervalMonths
                              ? `${t.maintenance.every} ${time.intervalMonths} ${time.intervalMonths === 1 ? t.maintenance.monthSingular : t.maintenance.monthPlural}`
                              : t.maintenance.notSet}
                          </p>
                          {time.nextDueDate ? (
                            <p className="mt-1 text-muted-foreground">
                              {t.maintenance.dueOn} {formatDate(time.nextDueDate, language)} (
                              {formatRemainingDays(time.remainingDays)})
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>
                          {t.maintenance.lastService}{' '}
                          <strong className="font-medium text-foreground">
                            {item.effectiveLastServiceDate
                              ? formatDate(item.effectiveLastServiceDate, language)
                              : t.maintenance.unknownDate}
                          </strong>
                          {' · '}
                          <strong className="font-medium text-foreground">
                            {item.effectiveLastServiceOdometerKm !== null
                              ? formatOdometer(item.effectiveLastServiceOdometerKm, language)
                              : t.maintenance.unknownKm}
                          </strong>
                        </span>
                        {item.baselineSource !== 'none' ? (
                          <Badge variant="outline">
                            {item.baselineSource === 'service_record'
                              ? t.maintenance.fromHistory
                              : item.baselineSource === 'manual_baseline'
                                ? t.maintenance.manualBaseline
                                : t.maintenance.historyAndBaseline}
                          </Badge>
                        ) : null}
                      </div>

                      {missingDataReasons.length > 0 ? (
                        <div className="flex items-start gap-2 rounded-md border border-status-soon-foreground/20 bg-status-soon px-3 py-2 text-xs text-status-soon-foreground">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <div className="space-y-0.5">
                            {missingDataReasons.map((reason) => (
                              <p key={reason}>{reason}</p>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => openLogForSchedule(schedule)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {t.maintenance.logService}
                        </Button>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={schedule.itemName}
                            onClick={() =>
                              void toggleSchedule.mutateAsync({
                                scheduleId: schedule.id,
                                isActive: !schedule.isActive,
                              })
                            }
                          >
                            {schedule.isActive ? (
                              <Pause className="h-4 w-4" />
                            ) : (
                              <Play className="h-4 w-4" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`${t.common.edit} ${schedule.itemName}`}
                            onClick={() => {
                              setEditingSchedule(schedule)
                              setScheduleDialogOpen(true)
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`${t.common.delete} ${schedule.itemName}`}
                            onClick={() => setDeletingSchedule(schedule)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                    </Card>
                  </Land>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <Land i={1} as="div" className="space-y-3 rounded-lg border border-border bg-card p-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  aria-label={t.maintenance.searchPlaceholder}
                  className="pl-9"
                  placeholder={t.maintenance.searchPlaceholder}
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
              </div>
              <Select
                aria-label={t.maintenance.categoryLabel}
                className="sm:w-48"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
              >
                <option value="">{t.maintenance.allCategories}</option>
                {MAINTENANCE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </Select>
              <Select
                aria-label={t.maintenance.sortNewest}
                className="sm:w-44"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as RecordSortOrder)}
              >
                <option value="date_desc">{t.maintenance.sortNewest}</option>
                <option value="date_asc">{t.maintenance.sortOldest}</option>
                <option value="cost_desc">{t.maintenance.sortCostHigh}</option>
                <option value="cost_asc">{t.maintenance.sortCostLow}</option>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Input
                type="date"
                aria-label={t.maintenance.dateFromLabel}
                title={t.maintenance.dateFromLabel}
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
              />
              <Input
                type="date"
                aria-label={t.maintenance.dateToLabel}
                title={t.maintenance.dateToLabel}
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
              />
              <Select
                aria-label={t.maintenance.completionAll}
                value={completionFilter}
                onChange={(event) =>
                  setCompletionFilter(event.target.value as RecordCompletionFilter)
                }
              >
                <option value="all">{t.maintenance.completionAll}</option>
                <option value="completed">{t.maintenance.completionCompleted}</option>
                <option value="incomplete">{t.maintenance.completionIncomplete}</option>
              </Select>
              <Select
                aria-label={t.maintenance.receiptAll}
                value={receiptFilter}
                onChange={(event) =>
                  setReceiptFilter(event.target.value as RecordReceiptFilter)
                }
              >
                <option value="all">{t.maintenance.receiptAll}</option>
                <option value="with_receipt">{t.maintenance.receiptWith}</option>
                <option value="without_receipt">{t.maintenance.receiptWithout}</option>
              </Select>
            </div>

            {hasRecordFilters ? (
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {t.common.showingPrefix} {filteredRecords.length} {t.common.ofWord}{' '}
                  {records.length}
                </span>
                <Button variant="ghost" size="sm" onClick={resetRecordFilters}>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.common.clearFilters}
                </Button>
              </div>
            ) : null}
          </Land>

          {recordsLoading ? (
            <Card className="h-48 animate-pulse bg-muted/40" />
          ) : records.length === 0 ? (
            <Land i={2} as="div">
              <EmptyState
                icon={<FileText className="h-6 w-6" aria-hidden="true" />}
                title={t.maintenance.noRecordsTitle}
                description={t.maintenance.noRecordsDesc}
                action={
                  <Button onClick={openNewRecord}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {t.maintenance.logFirstService}
                  </Button>
                }
              />
            </Land>
          ) : filteredRecords.length === 0 ? (
            <Land i={2} as="div">
              <Card>
                <CardContent className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground">
                  <span>{t.maintenance.noRecordsMatch}</span>
                  {hasRecordFilters ? (
                    <Button variant="outline" size="sm" onClick={resetRecordFilters}>
                      {t.common.clearFilters}
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            </Land>
          ) : (
            <Land i={2} as="div">
              <Card>
              <CardContent className="pt-5">
                {/* Mobile cards */}
                <div className="divide-y divide-border/60 md:hidden">
                  {filteredRecords.map((record) => {
                    const linkedName = record.maintenanceScheduleId
                      ? scheduleNameMap.get(record.maintenanceScheduleId)
                      : null

                    return (
                      <div key={record.id} className="space-y-2 py-3.5 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-foreground">{record.title}</p>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {formatDate(record.serviceDate, language)}
                              {record.odometerKm !== null
                                ? ` · ${formatOdometer(record.odometerKm, language)}`
                                : ''}
                            </p>
                          </div>
                          {record.costAmount !== null ? (
                            <span className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                              {formatCurrency(
                                record.costAmount,
                                record.currencyCode ?? profile?.defaultCurrency ?? 'USD',
                                language,
                              )}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <PendingSyncBadge status={record.pendingSyncStatus} />
                          {!record.isCompleted ? (
                            <Badge variant="outline">{t.maintenance.incomplete}</Badge>
                          ) : null}
                          {record.category ? (
                            <Badge variant="secondary">{record.category}</Badge>
                          ) : null}
                          {linkedName ? (
                            <Badge variant="ok">
                              {t.maintenance.linkedPrefix} {linkedName}
                            </Badge>
                          ) : null}
                          {record.workshopName ? (
                            <span className="text-xs text-muted-foreground">
                              {record.workshopName}
                            </span>
                          ) : null}
                        </div>

                        {record.description ? (
                          <p className="text-xs text-muted-foreground">{record.description}</p>
                        ) : null}
                        {record.notes ? (
                          <p className="text-xs text-muted-foreground italic">{record.notes}</p>
                        ) : null}

                        <div className="flex items-center justify-end gap-1 pt-1">
                          {record.receiptPath ? (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={openingReceiptId === record.id}
                              onClick={() => void handleOpenReceipt(record)}
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              {t.maintenance.receiptBtn}
                            </Button>
                          ) : null}
                          {!record.offlineMutationId ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`${t.common.edit} ${record.title}`}
                              onClick={() => {
                                setEditingRecord(record)
                                setPresetSchedule(null)
                                setRecordDialogOpen(true)
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          ) : null}
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`${t.common.delete} ${record.title}`}
                            onClick={() => setDeletingRecord(record)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Desktop table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs text-muted-foreground">
                        <th className="pb-2 pr-4 font-medium">{t.odometer.date}</th>
                        <th className="pb-2 pr-4 font-medium">{t.maintenance.serviceCol}</th>
                        <th className="pb-2 pr-4 font-medium">{t.odometer.odometer}</th>
                        <th className="pb-2 pr-4 font-medium">{t.maintenance.workshopCol}</th>
                        <th className="pb-2 pr-4 font-medium">{t.maintenance.costCol}</th>
                        <th className="pb-2 text-right font-medium">{t.odometer.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {filteredRecords.map((record) => {
                        const linkedName = record.maintenanceScheduleId
                          ? scheduleNameMap.get(record.maintenanceScheduleId)
                          : null

                        return (
                          <tr
                            key={record.id}
                            className="align-top transition-colors duration-150 hover:bg-muted/35"
                          >
                            <td className="py-3 pr-4 whitespace-nowrap text-foreground tabular-nums">
                              {formatDate(record.serviceDate, language)}
                            </td>
                            <td className="py-3 pr-4">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-medium text-foreground">{record.title}</span>
                                <PendingSyncBadge status={record.pendingSyncStatus} />
                                {!record.isCompleted ? (
                                  <Badge variant="outline">{t.maintenance.incomplete}</Badge>
                                ) : null}
                                {record.category ? (
                                  <Badge variant="secondary">{record.category}</Badge>
                                ) : null}
                                {linkedName ? (
                                  <Badge variant="ok">
                                    {t.maintenance.linkedPrefix} {linkedName}
                                  </Badge>
                                ) : null}
                              </div>
                              {record.description ? (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {record.description}
                                </p>
                              ) : null}
                              {record.notes ? (
                                <p className="mt-0.5 text-xs text-muted-foreground italic">
                                  {record.notes}
                                </p>
                              ) : null}
                            </td>
                            <td className="py-3 pr-4 whitespace-nowrap text-foreground tabular-nums">
                              {formatOdometer(record.odometerKm, language)}
                            </td>
                            <td className="py-3 pr-4 text-muted-foreground">
                              {record.workshopName ?? '—'}
                            </td>
                            <td className="py-3 pr-4 whitespace-nowrap font-semibold text-foreground tabular-nums">
                              {formatCurrency(
                                record.costAmount,
                                record.currencyCode ?? profile?.defaultCurrency ?? 'USD',
                                language,
                              )}
                            </td>
                            <td className="py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {record.receiptPath ? (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={openingReceiptId === record.id}
                                    onClick={() => void handleOpenReceipt(record)}
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t.maintenance.receiptBtn}
                                  </Button>
                                ) : null}
                                {!record.offlineMutationId ? (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`${t.common.edit} ${record.title}`}
                                    onClick={() => {
                                      setEditingRecord(record)
                                      setPresetSchedule(null)
                                      setRecordDialogOpen(true)
                                    }}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                ) : null}
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`${t.common.delete} ${record.title}`}
                                  onClick={() => setDeletingRecord(record)}
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
              </Card>
            </Land>
          )}
        </div>
      )}

      <ScheduleFormDialog
        open={scheduleDialogOpen}
        onClose={() => setScheduleDialogOpen(false)}
        schedule={editingSchedule}
        defaultDueSoonKm={profile?.defaultDueSoonKm}
        defaultDueSoonDays={profile?.defaultDueSoonDays}
        onSubmit={handleSaveSchedule}
      />

      <RecordFormDialog
        open={recordDialogOpen}
        onClose={() => setRecordDialogOpen(false)}
        schedules={schedules}
        existingReadings={readings}
        defaultCurrency={profile?.defaultCurrency ?? 'USD'}
        editingRecord={editingRecord}
        presetSchedule={presetSchedule}
        onSubmit={handleSaveRecord}
      />

      <SmartServiceEntryDialog
        open={smartEntryOpen}
        onClose={() => setSmartEntryOpen(false)}
        schedules={schedules}
        existingReadings={readings}
        defaultCurrency={profile?.defaultCurrency ?? 'USD'}
        onConfirmSave={handleCreateRecordFromAi}
      />

      <ReceiptExtractionDialog
        open={receiptExtractionOpen}
        onClose={() => setReceiptExtractionOpen(false)}
        schedules={schedules}
        existingReadings={readings}
        defaultCurrency={profile?.defaultCurrency ?? 'USD'}
        onConfirmSaveItem={handleCreateRecordFromAi}
      />

      <TemplatesDialog
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        vehicle={activeVehicle}
        schedules={schedules}
      />

      <Dialog
        open={Boolean(deletingSchedule)}
        onClose={() => setDeletingSchedule(null)}
        title={t.maintenance.deleteScheduleTitle}
        description={deletingSchedule?.itemName}
      >
        <p className="text-sm text-muted-foreground">{t.maintenance.deleteScheduleBody}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDeletingSchedule(null)}>
            {t.common.cancel}
          </Button>
          <Button
            variant="destructive"
            disabled={deleteSchedule.isPending}
            onClick={() => void handleDeleteSchedule()}
          >
            {deleteSchedule.isPending ? t.common.deleting : t.maintenance.deleteScheduleBtn}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(deletingRecord)}
        onClose={() => setDeletingRecord(null)}
        title={t.maintenance.deleteRecordTitle}
        description={
          deletingRecord
            ? `${deletingRecord.title} · ${formatDate(deletingRecord.serviceDate, language)}`
            : undefined
        }
      >
        <p className="text-sm text-muted-foreground">{t.maintenance.deleteRecordBody}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDeletingRecord(null)}>
            {t.common.cancel}
          </Button>
          <Button
            variant="destructive"
            disabled={deleteRecord.isPending}
            onClick={() => void handleDeleteRecord()}
          >
            {deleteRecord.isPending ? t.common.deleting : t.maintenance.deleteRecordBtn}
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
