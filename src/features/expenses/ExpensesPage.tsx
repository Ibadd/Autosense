import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Car, Receipt, RefreshCw, Search, X } from 'lucide-react'
import { EmptyState } from '@/components/layout/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { CategorySpendChart, MonthlySpendChart } from '@/features/expenses/ExpenseCharts'
import { MAINTENANCE_CATEGORIES } from '@/features/maintenance/constants'
import { useMaintenanceRecords } from '@/features/maintenance/hooks'
import { useLanguage } from '@/features/preferences/useLanguage'
import { useUserProfile } from '@/features/settings/hooks'
import { useActiveVehicle } from '@/features/vehicles/useActiveVehicle'
import { filterExpenseRecords, type ExpensePeriodPreset } from '@/lib/analytics'
import { getErrorMessage } from '@/lib/errors'
import { calculateMaintenanceExpenses } from '@/lib/expense-engine'
import { formatCurrency, formatDate, formatMonth, formatVehicleTitle } from '@/lib/format'

export function ExpensesPage() {
  const { activeVehicle } = useActiveVehicle()
  const { data: profile } = useUserProfile()
  const { language, t } = useLanguage()
  const recordsQuery = useMaintenanceRecords(activeVehicle?.id ?? null)
  const records = useMemo(() => recordsQuery.data ?? [], [recordsQuery.data])
  const { isLoading, error } = recordsQuery

  const [period, setPeriod] = useState<ExpensePeriodPreset>('all')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null)

  const defaultCurrency = profile?.defaultCurrency ?? 'USD'
  const hasActiveFilters =
    period !== 'all' || categoryFilter !== '' || searchQuery.trim().length > 0

  const unfilteredReport = useMemo(
    () => calculateMaintenanceExpenses(records, defaultCurrency),
    [records, defaultCurrency],
  )

  const scopedRecords = useMemo(
    () =>
      filterExpenseRecords(records, {
        period,
        category: categoryFilter,
        query: searchQuery,
      }),
    [records, period, categoryFilter, searchQuery],
  )

  const report = useMemo(
    () => calculateMaintenanceExpenses(scopedRecords, defaultCurrency),
    [scopedRecords, defaultCurrency],
  )

  const activeCurrency =
    selectedCurrency && report.byCurrency[selectedCurrency]
      ? selectedCurrency
      : (report.currencies[0] ?? null)

  const summary = activeCurrency ? report.byCurrency[activeCurrency] : null

  const filteredRecords = useMemo(() => {
    if (!activeCurrency) return []
    return scopedRecords.filter((record) => {
      if (record.costAmount === null) return false
      const code = record.currencyCode?.trim().toUpperCase() || defaultCurrency
      return code === activeCurrency
    })
  }, [scopedRecords, activeCurrency, defaultCurrency])

  const resetFilters = () => {
    setPeriod('all')
    setCategoryFilter('')
    setSearchQuery('')
  }

  if (!activeVehicle) {
    return (
      <div>
        <PageHeader title={t.expenses.title} description={t.expenses.desc} />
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
          <Link to="/maintenance">
            <Button variant="outline">{t.expenses.manageRecords}</Button>
          </Link>
        }
      />

      {error ? (
        <Alert
          variant="destructive"
          className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{getErrorMessage(error, 'Unable to load maintenance expenses.')}</span>
          <Button variant="outline" size="sm" onClick={() => void recordsQuery.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.common.retry}
          </Button>
        </Alert>
      ) : null}

      {isLoading ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <Card key={n} className="h-28 animate-pulse bg-muted/40" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="h-72 animate-pulse bg-muted/40" />
            <Card className="h-72 animate-pulse bg-muted/40" />
          </div>
        </div>
      ) : !hasAnyRecordedExpenses ? (
        <EmptyState
          icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
          title={t.expenses.emptyTitle}
          description={t.expenses.emptyDesc}
          action={
            <Link to="/maintenance">
              <Button>{t.expenses.goToMaintenance}</Button>
            </Link>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3 sm:flex-row sm:flex-wrap sm:items-center">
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
                className="sm:w-44"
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

          {!summary ? (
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
                aria-label="Maintenance expense summary"
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {t.expenses.totalSpend}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="truncate text-2xl font-semibold tracking-tight">
                      {formatCurrency(summary.totalAmount, summary.currencyCode, language)}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t.expenses.across} {summary.recordCount}{' '}
                      {summary.recordCount === 1
                        ? t.expenses.serviceRecordSingular
                        : t.expenses.serviceRecordPlural}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {t.expenses.averageCost}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="truncate text-2xl font-semibold tracking-tight">
                      {formatCurrency(summary.averageAmount, summary.currencyCode, language)}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{t.expenses.perRecorded}</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {t.expenses.latestActiveMonth}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="truncate text-2xl font-semibold tracking-tight">
                      {summary.monthlyTotals[0]
                        ? formatCurrency(
                            summary.monthlyTotals[0].total,
                            summary.currencyCode,
                            language,
                          )
                        : '—'}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {summary.monthlyTotals[0]
                        ? `${formatMonth(summary.monthlyTotals[0].month, language)} (${summary.monthlyTotals[0].count} ${summary.monthlyTotals[0].count === 1 ? t.dashboard.recordSingular : t.dashboard.recordPlural})`
                        : t.expenses.noMonthlyData}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {t.expenses.topCategory}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="truncate text-2xl font-semibold tracking-tight">
                      {summary.categoryBreakdown[0]
                        ? summary.categoryBreakdown[0].category === 'Uncategorized'
                          ? t.common.uncategorized
                          : summary.categoryBreakdown[0].category
                        : '—'}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {summary.categoryBreakdown[0]
                        ? `${formatCurrency(summary.categoryBreakdown[0].total, summary.currencyCode, language)} (${summary.categoryBreakdown[0].sharePercent}%)`
                        : t.expenses.noCategoryData}
                    </p>
                  </CardContent>
                </Card>
              </section>

              <div className="grid gap-6 lg:grid-cols-2">
                <MonthlySpendChart
                  monthlyTotals={summary.monthlyTotals}
                  currencyCode={summary.currencyCode}
                />
                <CategorySpendChart
                  categoryBreakdown={summary.categoryBreakdown}
                  currencyCode={summary.currencyCode}
                />
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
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
                        <tbody className="divide-y divide-border">
                          {summary.monthlyTotals.map((month) => (
                            <tr key={month.month}>
                              <td className="py-2.5 pr-4 font-medium text-foreground">
                                {formatMonth(month.month, language)}
                              </td>
                              <td className="py-2.5 pr-4 text-muted-foreground">{month.count}</td>
                              <td className="py-2.5 text-right whitespace-nowrap font-medium text-foreground">
                                {formatCurrency(month.total, summary.currencyCode, language)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>

                <Card className="min-w-0 lg:col-span-2">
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
                    <div className="divide-y divide-border md:hidden">
                      {filteredRecords.map((record) => (
                        <div key={record.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-medium text-foreground">{record.title}</span>
                            <span className="shrink-0 font-semibold text-foreground">
                              {formatCurrency(record.costAmount, summary.currencyCode, language)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                            <span>{formatDate(record.serviceDate, language)}</span>
                            <span>·</span>
                            <span>{record.category ?? t.common.uncategorized}</span>
                            {record.workshopName ? (
                              <>
                                <span>·</span>
                                <span>{record.workshopName}</span>
                              </>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop table */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-border text-xs text-muted-foreground">
                            <th className="pb-2 pr-4 font-medium">{t.odometer.date}</th>
                            <th className="pb-2 pr-4 font-medium">{t.maintenance.serviceCol}</th>
                            <th className="pb-2 pr-4 font-medium">
                              {t.maintenance.categoryLabel}
                            </th>
                            <th className="pb-2 pr-4 font-medium">{t.maintenance.workshopCol}</th>
                            <th className="pb-2 text-right font-medium">{t.expenses.amountCol}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {filteredRecords.map((record) => (
                            <tr key={record.id}>
                              <td className="py-2.5 pr-4 whitespace-nowrap text-foreground">
                                {formatDate(record.serviceDate, language)}
                              </td>
                              <td className="py-2.5 pr-4 font-medium text-foreground">
                                {record.title}
                              </td>
                              <td className="py-2.5 pr-4 text-muted-foreground">
                                {record.category ?? t.common.uncategorized}
                              </td>
                              <td className="py-2.5 pr-4 text-muted-foreground">
                                {record.workshopName ?? '—'}
                              </td>
                              <td className="py-2.5 text-right whitespace-nowrap font-medium text-foreground">
                                {formatCurrency(record.costAmount, summary.currencyCode, language)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
