import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Car, Receipt } from 'lucide-react'
import { EmptyState } from '@/components/layout/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useMaintenanceRecords } from '@/features/maintenance/hooks'
import { useLanguage } from '@/features/preferences/useLanguage'
import { useUserProfile } from '@/features/settings/hooks'
import { useActiveVehicle } from '@/features/vehicles/useActiveVehicle'
import { getErrorMessage } from '@/lib/errors'
import { calculateMaintenanceExpenses } from '@/lib/expense-engine'
import { formatCurrency, formatDate, formatMonth, formatVehicleTitle } from '@/lib/format'

export function ExpensesPage() {
  const { activeVehicle } = useActiveVehicle()
  const { data: profile } = useUserProfile()
  const { language, t } = useLanguage()
  const {
    data: records = [],
    isLoading,
    error,
  } = useMaintenanceRecords(activeVehicle?.id ?? null)

  const defaultCurrency = profile?.defaultCurrency ?? 'USD'

  const report = useMemo(
    () => calculateMaintenanceExpenses(records, defaultCurrency),
    [records, defaultCurrency],
  )

  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null)
  const activeCurrency =
    selectedCurrency && report.byCurrency[selectedCurrency]
      ? selectedCurrency
      : (report.currencies[0] ?? null)

  const summary = activeCurrency ? report.byCurrency[activeCurrency] : null

  const filteredRecords = useMemo(() => {
    if (!activeCurrency) return []
    return records.filter((record) => {
      if (record.costAmount === null) return false
      const code = record.currencyCode?.trim().toUpperCase() || defaultCurrency
      return code === activeCurrency
    })
  }, [records, activeCurrency, defaultCurrency])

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
        <Alert variant="destructive">
          {getErrorMessage(error, 'Unable to load maintenance expenses.')}
        </Alert>
      ) : null}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="h-28 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : !summary ? (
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
                <div className="text-2xl font-semibold tracking-tight">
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
                <div className="text-2xl font-semibold tracking-tight">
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
                <div className="text-2xl font-semibold tracking-tight">
                  {summary.monthlyTotals[0]
                    ? formatCurrency(summary.monthlyTotals[0].total, summary.currencyCode, language)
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
                <div className="text-2xl font-semibold tracking-tight">
                  {summary.categoryBreakdown[0]?.category ?? '—'}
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
            <Card>
              <CardHeader>
                <CardTitle>{t.expenses.byCategoryTitle}</CardTitle>
                <CardDescription>{t.expenses.byCategoryDesc}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {summary.categoryBreakdown.map((item) => (
                  <div key={item.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-foreground">
                        {item.category}{' '}
                        <span className="text-xs font-normal text-muted-foreground">
                          ({item.count} · {t.expenses.avgShort}{' '}
                          {formatCurrency(item.average, summary.currencyCode, language)})
                        </span>
                      </span>
                      <span className="font-medium text-foreground">
                        {formatCurrency(item.total, summary.currencyCode, language)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.min(100, Math.max(2, item.sharePercent))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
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
                          <td className="py-2.5 text-right font-medium text-foreground">
                            {formatCurrency(month.total, summary.currencyCode, language)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>
                  {t.expenses.historyTitle} ({summary.currencyCode})
                </CardTitle>
                <CardDescription>{t.expenses.historyDesc}</CardDescription>
              </div>
              {report.recordsWithoutCostCount > 0 ? (
                <Badge variant="outline">
                  {report.recordsWithoutCostCount} {t.expenses.withoutCostExcluded}
                </Badge>
              ) : null}
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="pb-2 pr-4 font-medium">{t.odometer.date}</th>
                      <th className="pb-2 pr-4 font-medium">{t.maintenance.serviceCol}</th>
                      <th className="pb-2 pr-4 font-medium">{t.maintenance.categoryLabel}</th>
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
                        <td className="py-2.5 pr-4 font-medium text-foreground">{record.title}</td>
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
        </>
      )}
    </div>
  )
}
