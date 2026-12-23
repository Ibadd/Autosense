import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  Car,
  ExternalLink,
  Link2,
  Package,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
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
import { CategorySpendChart, MonthlySpendChart } from '@/features/expenses/ExpenseCharts'
import { getReceiptSignedUrl } from '@/features/maintenance/api'
import { MAINTENANCE_CATEGORIES } from '@/features/maintenance/constants'
import { useMaintenanceRecords } from '@/features/maintenance/hooks'
import { getPartPurchaseReceiptSignedUrl } from '@/features/part-purchases/api'
import {
  isPartPurchaseCategory,
  PART_PURCHASE_CATEGORIES,
} from '@/features/part-purchases/constants'
import {
  useCreatePartPurchase,
  useDeletePartPurchase,
  usePartPurchases,
  useUpdatePartPurchase,
} from '@/features/part-purchases/hooks'
import { PartPurchaseFormDialog } from '@/features/part-purchases/PartPurchaseFormDialog'
import type { PartPurchaseFormValues } from '@/features/part-purchases/schemas'
import { useLanguage } from '@/features/preferences/useLanguage'
import { PendingSyncBadge } from '@/features/pwa/PendingSyncBadge'
import { usePwa } from '@/features/pwa/usePwa'
import { useUserProfile } from '@/features/settings/hooks'
import { useActiveVehicle } from '@/features/vehicles/useActiveVehicle'
import { filterUnifiedExpenses, type ExpensePeriodPreset } from '@/lib/analytics'
import { getErrorMessage } from '@/lib/errors'
import {
  buildUnifiedExpenses,
  calculateUnifiedExpenses,
  type ExpenseSourceFilter,
  type UnifiedExpenseItem,
} from '@/lib/expense-engine'
import { formatCurrency, formatDate, formatMonth, formatVehicleTitle } from '@/lib/format'
import type { PartPurchase } from '@/types/domain'

export function ExpensesPage() {
  const { activeVehicle } = useActiveVehicle()
  const { data: profile } = useUserProfile()
  const { language, t } = useLanguage()
  const { discardQueuedItem } = usePwa()
  const vehicleId = activeVehicle?.id ?? null

  const recordsQuery = useMaintenanceRecords(vehicleId)
  const partPurchasesQuery = usePartPurchases(vehicleId)
  const createPartPurchase = useCreatePartPurchase(vehicleId ?? '')
  const updatePartPurchase = useUpdatePartPurchase(vehicleId ?? '')
  const deletePartPurchase = useDeletePartPurchase(vehicleId ?? '')

  const records = useMemo(() => recordsQuery.data ?? [], [recordsQuery.data])
  const partPurchases = useMemo(() => partPurchasesQuery.data ?? [], [partPurchasesQuery.data])
  const isLoading = recordsQuery.isLoading || partPurchasesQuery.isLoading
  const error = recordsQuery.error ?? partPurchasesQuery.error

  const [sourceFilter, setSourceFilter] = useState<ExpenseSourceFilter>('all')
  const [period, setPeriod] = useState<ExpensePeriodPreset>('all')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null)

  const [partDialogOpen, setPartDialogOpen] = useState(false)
  const [editingPurchase, setEditingPurchase] = useState<PartPurchase | null>(null)
  const [deletingPurchase, setDeletingPurchase] = useState<PartPurchase | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const defaultCurrency = profile?.defaultCurrency ?? 'USD'
  const hasActiveFilters =
    sourceFilter !== 'all' ||
    period !== 'all' ||
    categoryFilter !== '' ||
    searchQuery.trim().length > 0

  const recordsById = useMemo(() => {
    const map = new Map<string, string>()
    for (const rec of records) {
      map.set(rec.id, rec.title)
    }
    return map
  }, [records])

  const allUnifiedItems = useMemo(
    () => buildUnifiedExpenses(records, partPurchases),
    [records, partPurchases],
  )

  const unfilteredReport = useMemo(
    () => calculateUnifiedExpenses(allUnifiedItems, defaultCurrency),
    [allUnifiedItems, defaultCurrency],
  )

  const scopedItems = useMemo(
    () =>
      filterUnifiedExpenses(allUnifiedItems, {
        source: sourceFilter,
        period,
        category: categoryFilter,
        query: searchQuery,
      }),
    [allUnifiedItems, sourceFilter, period, categoryFilter, searchQuery],
  )

  const report = useMemo(
    () => calculateUnifiedExpenses(scopedItems, defaultCurrency),
    [scopedItems, defaultCurrency],
  )

  const activeCurrency =
    selectedCurrency && report.byCurrency[selectedCurrency]
      ? selectedCurrency
      : (report.currencies[0] ?? null)

  const summary = activeCurrency ? report.byCurrency[activeCurrency] : null

  const filteredItems = useMemo(() => {
    if (!activeCurrency) return []
    return scopedItems.filter((item) => {
      if (item.amount === null) return false
      const code = item.currencyCode?.trim().toUpperCase() || defaultCurrency
      return code === activeCurrency
    })
  }, [scopedItems, activeCurrency, defaultCurrency])

  const resetFilters = () => {
    setSourceFilter('all')
    setPeriod('all')
    setCategoryFilter('')
    setSearchQuery('')
  }

  const formatCategoryLabel = (category: string | null) => {
    if (!category) return t.common.uncategorized
    if (isPartPurchaseCategory(category)) {
      return t.expenses.partCategories[category]
    }
    return category
  }

  const handleOpenAddPart = () => {
    setActionError(null)
    setEditingPurchase(null)
    setPartDialogOpen(true)
  }

  const handleOpenEditPart = (purchase: PartPurchase) => {
    setActionError(null)
    setEditingPurchase(purchase)
    setPartDialogOpen(true)
  }

  const handlePartFormSubmit = async (payload: {
    values: PartPurchaseFormValues
    receiptFile: File | null
    removeExistingReceipt: boolean
  }) => {
    setActionError(null)
    if (editingPurchase) {
      await updatePartPurchase.mutateAsync({
        existingPurchase: editingPurchase,
        values: payload.values,
        receiptFile: payload.receiptFile,
        removeExistingReceipt: payload.removeExistingReceipt,
      })
    } else {
      await createPartPurchase.mutateAsync({
        values: payload.values,
        receiptFile: payload.receiptFile,
      })
    }
  }

  const handleConfirmDeletePart = async () => {
    if (!deletingPurchase) return
    setActionError(null)
    try {
      if (deletingPurchase.offlineMutationId) {
        await discardQueuedItem(deletingPurchase.offlineMutationId)
      } else {
        await deletePartPurchase.mutateAsync(deletingPurchase)
      }
      setDeletingPurchase(null)
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to delete self-purchased item.'))
    }
  }

  const handleOpenReceipt = async (item: UnifiedExpenseItem) => {
    if (!item.receiptPath) return
    setActionError(null)
    // Open window synchronously before await to avoid Safari/iOS popup blockers
    const popup = window.open('', '_blank', 'noopener,noreferrer')
    try {
      const signedUrl =
        item.source === 'self_purchased'
          ? await getPartPurchaseReceiptSignedUrl(item.receiptPath)
          : await getReceiptSignedUrl(item.receiptPath)
      if (popup) {
        popup.location.href = signedUrl
      } else {
        window.location.assign(signedUrl)
      }
    } catch (err) {
      if (popup) popup.close()
      setActionError(getErrorMessage(err, 'Unable to open receipt.'))
    }
  }

  if (!activeVehicle) {
    return (
      <div>
        <PageHeader title={t.expenses.title} description={t.expenses.desc} />
        <Land i={0} as="div">
          <EmptyState
            icon={<Car className="h-6 w-6" aria-hidden="true" />}
            title={t.expenses.selectVehicleFirst}
            description={t.expenses.selectVehicleDesc}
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

  const hasAnyRecordedExpenses = unfilteredReport.currencies.length > 0

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.expenses.title}
        description={`${formatVehicleTitle(activeVehicle)} ${t.expenses.vehicleDescSuffix}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={handleOpenAddPart}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t.expenses.addPartBtn.replace(/^\+\s*/, '')}
            </Button>
            <Link to="/maintenance">
              <Button variant="outline">{t.expenses.manageRecords}</Button>
            </Link>
          </div>
        }
      />

      {error ? (
        <Alert
          variant="destructive"
          className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{getErrorMessage(error, 'Unable to load vehicle expenses.')}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void recordsQuery.refetch()
              void partPurchasesQuery.refetch()
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.common.retry}
          </Button>
        </Alert>
      ) : null}

      {actionError ? (
        <Alert variant="destructive" className="flex items-center justify-between gap-2">
          <span>{actionError}</span>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t.common.close}
            onClick={() => setActionError(null)}
          >
            <X className="h-4 w-4" />
          </Button>
        </Alert>
      ) : null}

      {isLoading ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <Card key={n} className="p-5">
                <div className="h-3.5 w-24 animate-pulse rounded bg-muted" />
                <div className="mt-3 h-7 w-32 animate-pulse rounded bg-muted" />
                <div className="mt-2 h-3 w-28 animate-pulse rounded bg-muted/70" />
              </Card>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <div className="h-4 w-40 animate-pulse rounded bg-muted" />
              <div className="mt-4 h-52 animate-pulse rounded-lg bg-muted/50" />
            </Card>
            <Card className="p-5">
              <div className="h-4 w-40 animate-pulse rounded bg-muted" />
              <div className="mt-4 h-52 animate-pulse rounded-lg bg-muted/50" />
            </Card>
          </div>
        </div>
      ) : !hasAnyRecordedExpenses ? (
        <Land i={0} as="div">
          <EmptyState
            icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
            title={t.expenses.emptyTitle}
            description={t.expenses.emptyDesc}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={handleOpenAddPart}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t.expenses.addPartBtn.replace(/^\+\s*/, '')}
                </Button>
                <Link to="/maintenance">
                  <Button variant="outline">{t.expenses.goToMaintenance}</Button>
                </Link>
              </div>
            }
          />
        </Land>
      ) : (
        <>
          <Land i={0} as="div" className="cb-pane flex flex-col gap-3 p-4">
            {/* Source segmented control */}
            <Segmented
              label={t.expenses.sourceFilterLabel}
              layoutGroupId="expenses-source-seg"
              className="w-full sm:w-auto sm:self-start"
              value={sourceFilter}
              onChange={setSourceFilter}
              items={[
                { id: 'all', label: t.expenses.sourceAll },
                {
                  id: 'workshop',
                  label: t.expenses.sourceWorkshop,
                  icon: <Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
                },
                {
                  id: 'self_purchased',
                  label: t.expenses.sourceSelfPurchased,
                  icon: <Package className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
                },
              ]}
            />

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="relative min-w-0 flex-1 sm:min-w-52">
                <Search
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  aria-label={t.expenses.searchPlaceholder}
                  className="pl-9"
                  placeholder={t.expenses.searchPlaceholder}
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                <Select
                  aria-label={t.expenses.periodAll}
                  className="sm:w-44"
                  value={period}
                  onChange={(event) => setPeriod(event.target.value as ExpensePeriodPreset)}
                >
                  <option value="all">{t.expenses.periodAll}</option>
                  <option value="this_year">{t.expenses.periodThisYear}</option>
                  <option value="last_12_months">{t.expenses.periodLast12}</option>
                  <option value="last_6_months">{t.expenses.periodLast6}</option>
                  <option value="last_3_months">{t.expenses.periodLast3}</option>
                </Select>

                <Select
                  aria-label={t.maintenance.categoryLabel}
                  className="sm:w-48"
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                >
                  <option value="">{t.maintenance.allCategories}</option>
                  {sourceFilter !== 'workshop' ? (
                    <optgroup label={t.expenses.categoryGroupSelfPurchased}>
                      {PART_PURCHASE_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {t.expenses.partCategories[category]}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {sourceFilter !== 'self_purchased' ? (
                    <optgroup label={t.expenses.categoryGroupWorkshop}>
                      {MAINTENANCE_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </Select>
              </div>

              {hasActiveFilters ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="self-start sm:self-auto"
                  onClick={resetFilters}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.common.clearFilters}
                </Button>
              ) : null}
            </div>
          </Land>

          {!summary ? (
            <Land i={1} as="div">
              <EmptyState
                icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
                title={t.expenses.noMatchingTitle}
                description={t.expenses.noMatchingDesc}
                action={
                  <Button variant="outline" onClick={resetFilters}>
                    {t.common.clearFilters}
                  </Button>
                }
              />
            </Land>
          ) : (
            <>
              {report.currencies.length > 1 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {t.expenses.currencySwitchHint}
                  </span>
                  {report.currencies.map((code) => (
                    <Button
                      key={code}
                      size="sm"
                      variant={code === activeCurrency ? 'default' : 'outline'}
                      onClick={() => setSelectedCurrency(code)}
                    >
                      {code}
                    </Button>
                  ))}
                </div>
              ) : null}

              <section
                aria-label="Vehicle expense summary"
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <Land i={1} as="div" className="h-full">
                  <Card className="h-full hover:border-border">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {t.expenses.totalExpenses}
                      </CardTitle>
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/80 text-muted-foreground">
                        <Receipt className="h-4 w-4" aria-hidden="true" />
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="truncate text-2xl font-semibold tracking-tight tabular-nums">
                        {formatCurrency(summary.totalAmount, summary.currencyCode, language)}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                        {t.expenses.across} {summary.recordCount}{' '}
                        {summary.recordCount === 1
                          ? t.expenses.itemSingular
                          : t.expenses.itemPlural}
                      </p>
                    </CardContent>
                  </Card>
                </Land>

                <Land i={2} as="div" className="h-full">
                  <Card className="h-full hover:border-border">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {t.expenses.workshopTotal}
                      </CardTitle>
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/80 text-muted-foreground">
                        <Wrench className="h-4 w-4" aria-hidden="true" />
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="truncate text-2xl font-semibold tracking-tight tabular-nums">
                        {formatCurrency(summary.workshopTotal, summary.currencyCode, language)}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                        {summary.workshopCount}{' '}
                        {summary.workshopCount === 1
                          ? t.expenses.serviceRecordSingular
                          : t.expenses.serviceRecordPlural}{' '}
                        · {summary.workshopSharePercent}% {t.expenses.ofTotal}
                      </p>
                    </CardContent>
                  </Card>
                </Land>

                <Land i={3} as="div" className="h-full">
                  <Card className="h-full hover:border-border">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {t.expenses.selfPurchasedTotal}
                      </CardTitle>
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-status-ok text-status-ok-foreground">
                        <Package className="h-4 w-4" aria-hidden="true" />
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="truncate text-2xl font-semibold tracking-tight tabular-nums">
                        {formatCurrency(summary.selfPurchasedTotal, summary.currencyCode, language)}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                        {summary.selfPurchasedCount}{' '}
                        {summary.selfPurchasedCount === 1
                          ? t.expenses.partSingular
                          : t.expenses.partPlural}{' '}
                        · {summary.selfPurchasedSharePercent}% {t.expenses.ofTotal}
                      </p>
                    </CardContent>
                  </Card>
                </Land>

                <Land i={4} as="div" className="h-full">
                  <Card className="h-full hover:border-border">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {t.expenses.topCategory}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="truncate text-2xl font-semibold tracking-tight">
                        {summary.categoryBreakdown[0]
                          ? formatCategoryLabel(
                              summary.categoryBreakdown[0].category === 'Uncategorized'
                                ? null
                                : summary.categoryBreakdown[0].category,
                            )
                          : '—'}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                        {summary.categoryBreakdown[0]
                          ? `${formatCurrency(summary.categoryBreakdown[0].total, summary.currencyCode, language)} (${summary.categoryBreakdown[0].sharePercent}%)`
                          : t.expenses.noCategoryData}
                      </p>
                    </CardContent>
                  </Card>
                </Land>
              </section>

              <div className="grid gap-6 lg:grid-cols-2">
                <Land i={5} as="div" className="min-w-0">
                  <MonthlySpendChart
                    monthlyTotals={summary.monthlyTotals}
                    currencyCode={summary.currencyCode}
                  />
                </Land>
                <Land i={6} as="div" className="min-w-0">
                  <CategorySpendChart
                    categoryBreakdown={summary.categoryBreakdown}
                    currencyCode={summary.currencyCode}
                  />
                </Land>
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                <Land i={7} as="div" className="min-w-0">
                  <Card className="min-w-0">
                  <CardHeader>
                    <CardTitle>{t.expenses.monthlyTitle}</CardTitle>
                    <CardDescription>{t.expenses.monthlyDesc}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-border text-xs text-muted-foreground">
                            <th className="pb-2 pr-4 font-medium">{t.expenses.monthCol}</th>
                            <th className="pb-2 pr-4 font-medium">{t.expenses.recordsCol}</th>
                            <th className="pb-2 text-right font-medium">{t.expenses.totalCol}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {summary.monthlyTotals.map((month) => (
                            <tr
                              key={month.month}
                              className="transition-colors duration-150 hover:bg-muted/35"
                            >
                              <td className="py-2.5 pr-4 font-medium text-foreground">
                                {formatMonth(month.month, language)}
                              </td>
                              <td className="py-2.5 pr-4 text-muted-foreground tabular-nums">
                                {month.count}
                              </td>
                              <td className="py-2.5 text-right whitespace-nowrap font-medium text-foreground tabular-nums">
                                {formatCurrency(month.total, summary.currencyCode, language)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                  </Card>
                </Land>

                <Land i={8} as="div" className="min-w-0 lg:col-span-2">
                  <Card className="min-w-0">
                  <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle>
                        {t.expenses.historyTitle} ({summary.currencyCode})
                      </CardTitle>
                      <CardDescription>{t.expenses.historyDesc}</CardDescription>
                    </div>
                    {report.recordsWithoutCostCount > 0 ? (
                      <Badge variant="outline" className="self-start sm:self-auto">
                        {report.recordsWithoutCostCount} {t.expenses.withoutCostExcluded}
                      </Badge>
                    ) : null}
                  </CardHeader>
                  <CardContent>
                    {/* Mobile stacked cards */}
                    <div className="divide-y divide-border/60 md:hidden">
                      {filteredItems.map((item) => {
                        const linkedTitle = item.linkedServiceRecordId
                          ? recordsById.get(item.linkedServiceRecordId)
                          : null
                        return (
                          <div key={item.id} className="space-y-1.5 py-3.5 first:pt-0 last:pb-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge
                                    variant={item.source === 'workshop' ? 'secondary' : 'ok'}
                                  >
                                    {item.source === 'workshop'
                                      ? t.expenses.sourceWorkshop
                                      : t.expenses.sourceSelfPurchased}
                                  </Badge>
                                  <PendingSyncBadge status={item.pendingSyncStatus} />
                                  <span className="font-medium text-foreground">{item.title}</span>
                                </div>
                                {item.brandOrPartNumber ? (
                                  <p className="text-xs text-muted-foreground">
                                    {item.brandOrPartNumber}
                                  </p>
                                ) : null}
                              </div>
                              <span className="shrink-0 font-semibold text-foreground tabular-nums">
                                {formatCurrency(item.amount, summary.currencyCode, language)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">
                              <span>{formatDate(item.date, language)}</span>
                              <span>·</span>
                              <span>{formatCategoryLabel(item.category)}</span>
                              {item.vendorOrWorkshop ? (
                                <>
                                  <span>·</span>
                                  <span>{item.vendorOrWorkshop}</span>
                                </>
                              ) : null}
                              {item.source === 'self_purchased' &&
                              item.quantity !== undefined &&
                              item.quantity !== 1 ? (
                                <>
                                  <span>·</span>
                                  <span>
                                    {item.quantity} ×{' '}
                                    {formatCurrency(
                                      item.unitPrice ?? 0,
                                      summary.currencyCode,
                                      language,
                                    )}
                                  </span>
                                </>
                              ) : null}
                            </div>

                            {linkedTitle ? (
                              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                                <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>
                                  {t.expenses.installedDuring}: {linkedTitle}
                                </span>
                              </p>
                            ) : null}

                            {item.source === 'self_purchased' || item.receiptPath ? (
                              <div className="flex items-center gap-1 pt-1">
                                {item.receiptPath ? (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => void handleOpenReceipt(item)}
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t.expenses.viewReceipt}
                                  </Button>
                                ) : null}
                                {item.originalPartPurchase ? (
                                  <>
                                    {!item.originalPartPurchase.offlineMutationId ? (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={t.expenses.editPart}
                                        onClick={() =>
                                          handleOpenEditPart(item.originalPartPurchase!)
                                        }
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                    ) : null}
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      aria-label={t.expenses.deletePart}
                                      onClick={() =>
                                        setDeletingPurchase(item.originalPartPurchase!)
                                      }
                                    >
                                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                    </Button>
                                  </>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        )
                      })}
                    </div>

                    {/* Desktop table */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-border text-xs text-muted-foreground">
                            <th className="pb-2 pr-3 font-medium">{t.odometer.date}</th>
                            <th className="pb-2 pr-3 font-medium">{t.expenses.sourceCol}</th>
                            <th className="pb-2 pr-3 font-medium">{t.maintenance.serviceCol}</th>
                            <th className="pb-2 pr-3 font-medium">
                              {t.maintenance.categoryLabel}
                            </th>
                            <th className="pb-2 pr-3 font-medium">
                              {t.expenses.vendorWorkshopCol}
                            </th>
                            <th className="pb-2 pr-3 text-right font-medium">
                              {t.expenses.amountCol}
                            </th>
                            <th className="pb-2 text-right font-medium">
                              {t.expenses.actionsCol}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {filteredItems.map((item) => {
                            const linkedTitle = item.linkedServiceRecordId
                              ? recordsById.get(item.linkedServiceRecordId)
                              : null
                            return (
                              <tr
                                key={item.id}
                                className="transition-colors duration-150 hover:bg-muted/35"
                              >
                                <td className="py-3 pr-3 whitespace-nowrap text-foreground tabular-nums">
                                  {formatDate(item.date, language)}
                                </td>
                                <td className="py-3 pr-3 whitespace-nowrap">
                                  <Badge
                                    variant={item.source === 'workshop' ? 'secondary' : 'ok'}
                                  >
                                    {item.source === 'workshop'
                                      ? t.expenses.sourceWorkshop
                                      : t.expenses.sourceSelfPurchased}
                                  </Badge>
                                </td>
                                <td className="py-3 pr-3">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-medium text-foreground">
                                      {item.title}
                                    </span>
                                    <PendingSyncBadge status={item.pendingSyncStatus} />
                                  </div>
                                  {item.brandOrPartNumber ? (
                                    <div className="text-xs text-muted-foreground">
                                      {item.brandOrPartNumber}
                                    </div>
                                  ) : null}
                                  {item.source === 'self_purchased' &&
                                  item.quantity !== undefined &&
                                  item.quantity !== 1 ? (
                                    <div className="text-xs text-muted-foreground tabular-nums">
                                      {item.quantity} ×{' '}
                                      {formatCurrency(
                                        item.unitPrice ?? 0,
                                        summary.currencyCode,
                                        language,
                                      )}
                                    </div>
                                  ) : null}
                                  {linkedTitle ? (
                                    <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                                      <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                                      <span>
                                        {t.expenses.installedDuring}: {linkedTitle}
                                      </span>
                                    </div>
                                  ) : null}
                                </td>
                                <td className="py-3 pr-3 text-muted-foreground">
                                  {formatCategoryLabel(item.category)}
                                </td>
                                <td className="py-3 pr-3 text-muted-foreground">
                                  {item.vendorOrWorkshop ?? '—'}
                                </td>
                                <td className="py-3 pr-3 text-right whitespace-nowrap font-semibold text-foreground tabular-nums">
                                  {formatCurrency(item.amount, summary.currencyCode, language)}
                                </td>
                                <td className="py-2.5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center justify-end gap-1">
                                    {item.receiptPath ? (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={t.expenses.viewReceipt}
                                        onClick={() => void handleOpenReceipt(item)}
                                      >
                                        <ExternalLink className="h-3.5 w-3.5" />
                                      </Button>
                                    ) : null}
                                    {item.originalPartPurchase ? (
                                      <>
                                        {!item.originalPartPurchase.offlineMutationId ? (
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={t.expenses.editPart}
                                            onClick={() =>
                                              handleOpenEditPart(item.originalPartPurchase!)
                                            }
                                          >
                                            <Pencil className="h-3.5 w-3.5" />
                                          </Button>
                                        ) : null}
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          aria-label={t.expenses.deletePart}
                                          onClick={() =>
                                            setDeletingPurchase(item.originalPartPurchase!)
                                          }
                                        >
                                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                        </Button>
                                      </>
                                    ) : null}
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
              </div>
            </>
          )}
        </>
      )}

      <PartPurchaseFormDialog
        open={partDialogOpen}
        onClose={() => {
          setPartDialogOpen(false)
          setEditingPurchase(null)
        }}
        maintenanceRecords={records}
        defaultCurrency={defaultCurrency}
        editingPurchase={editingPurchase}
        onSubmit={handlePartFormSubmit}
      />

      <Dialog
        open={Boolean(deletingPurchase)}
        onClose={() => setDeletingPurchase(null)}
        title={t.expenses.deletePartTitle}
        description={deletingPurchase?.itemName}
      >
        <p className="text-sm text-muted-foreground">{t.expenses.deletePartConfirm}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => setDeletingPurchase(null)}
            disabled={deletePartPurchase.isPending}
          >
            {t.common.cancel}
          </Button>
          <Button
            variant="destructive"
            onClick={() => void handleConfirmDeletePart()}
            disabled={deletePartPurchase.isPending}
          >
            {deletePartPurchase.isPending ? t.common.deleting : t.common.delete}
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
