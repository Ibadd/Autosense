import {
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { isPartPurchaseCategory } from '@/features/part-purchases/constants'
import { useLanguage } from '@/features/preferences/useLanguage'
import {
  buildMonthlyExpenseChartData,
  type MonthlyExpenseChartPoint,
} from '@/lib/analytics'
import type {
  CategoryExpenseSummary,
  MonthlyExpenseSummary,
  UnifiedMonthlyExpenseSummary,
} from '@/lib/expense-engine'
import { formatCompactNumber, formatCurrency, formatMonth } from '@/lib/format'
import type { AppLanguage } from '@/lib/i18n/translations'

const CATEGORY_CHART_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)',
]

interface MonthlySpendTooltipProps {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: MonthlyExpenseChartPoint }>
  currencyCode: string
  language: AppLanguage
  recordSingular: string
  recordPlural: string
  workshopLabel: string
  selfPurchasedLabel: string
  showBreakdown: boolean
}

function MonthlySpendTooltip({
  active,
  payload,
  currencyCode,
  language,
  recordSingular,
  recordPlural,
  workshopLabel,
  selfPurchasedLabel,
  showBreakdown,
}: MonthlySpendTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0]?.payload
  if (!point) return null

  return (
    <div className="rounded-xl border border-border/70 bg-popover/95 px-3 py-2.5 text-xs text-popover-foreground shadow-lg backdrop-blur-xs">
      <p className="font-medium text-muted-foreground">{formatMonth(point.month, language)}</p>
      <p className="mt-1 text-sm font-semibold tracking-tight tabular-nums">
        {formatCurrency(point.total, currencyCode, language)}
      </p>
      {showBreakdown ? (
        <div className="mt-2 space-y-1 border-t border-border/60 pt-1.5">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--chart-1)' }}
              />
              {workshopLabel}
            </span>
            <span className="font-medium tabular-nums">
              {formatCurrency(point.workshopTotal ?? 0, currencyCode, language)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--chart-2)' }}
              />
              {selfPurchasedLabel}
            </span>
            <span className="font-medium tabular-nums">
              {formatCurrency(point.selfPurchasedTotal ?? 0, currencyCode, language)}
            </span>
          </div>
        </div>
      ) : null}
      <p className="mt-1.5 text-muted-foreground tabular-nums">
        {point.count} {point.count === 1 ? recordSingular : recordPlural}
      </p>
    </div>
  )
}

interface MonthlySpendChartProps {
  monthlyTotals: Array<MonthlyExpenseSummary | UnifiedMonthlyExpenseSummary>
  currencyCode: string
  title?: string
  description?: string
  maxMonths?: number
  action?: React.ReactNode
}

export function MonthlySpendChart({
  monthlyTotals,
  currencyCode,
  title,
  description,
  maxMonths = 12,
  action,
}: MonthlySpendChartProps) {
  const { language, t } = useLanguage()
  const chartData = buildMonthlyExpenseChartData(monthlyTotals, maxMonths)
  const hasSourceBreakdown = chartData.some(
    (point) => point.workshopTotal !== undefined || point.selfPurchasedTotal !== undefined,
  )

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
        <div>
          <CardTitle>{title ?? t.expenses.monthlyChartTitle}</CardTitle>
          <CardDescription>{description ?? t.expenses.monthlyChartDesc}</CardDescription>
        </div>
        {action}
      </CardHeader>
      <CardContent>
        {chartData.length === 0 ? (
          <p className="py-10 text-center text-xs text-muted-foreground">
            {t.expenses.noMonthlyData}
          </p>
        ) : (
          <div className="space-y-3">
            {hasSourceBreakdown ? (
              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: 'var(--chart-1)' }}
                  />
                  {t.expenses.sourceWorkshop}
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: 'var(--chart-2)' }}
                  />
                  {t.expenses.sourceSelfPurchased}
                </span>
              </div>
            ) : null}

            <div className="h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="var(--chart-grid)"
                    strokeDasharray="3 3"
                    strokeOpacity={0.55}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="month"
                    tickFormatter={(value: string) => formatMonth(value, language)}
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    tickFormatter={(value: number) => formatCompactNumber(value, language)}
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--muted)', opacity: 0.45 }}
                    content={
                      <MonthlySpendTooltip
                        currencyCode={currencyCode}
                        language={language}
                        recordSingular={t.expenses.itemSingular}
                        recordPlural={t.expenses.itemPlural}
                        workshopLabel={t.expenses.sourceWorkshop}
                        selfPurchasedLabel={t.expenses.sourceSelfPurchased}
                        showBreakdown={hasSourceBreakdown}
                      />
                    }
                  />
                  {hasSourceBreakdown ? (
                    <>
                      <Bar
                        dataKey="workshopTotal"
                        stackId="spend"
                        fill="var(--chart-1)"
                        radius={[0, 0, 0, 0]}
                        maxBarSize={40}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="selfPurchasedTotal"
                        stackId="spend"
                        fill="var(--chart-2)"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={40}
                        isAnimationActive={false}
                      />
                    </>
                  ) : (
                    <Bar
                      dataKey="total"
                      fill="var(--chart-1)"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={40}
                      isAnimationActive={false}
                    />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

interface CategoryDatum extends CategoryExpenseSummary {
  fill: string
  displayLabel: string
}

interface CategoryTooltipProps {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: CategoryDatum }>
  currencyCode: string
  language: AppLanguage
}

function CategoryTooltip({
  active,
  payload,
  currencyCode,
  language,
}: CategoryTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const item = payload[0]?.payload
  if (!item) return null

  return (
    <div className="rounded-xl border border-border/70 bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-lg backdrop-blur-xs">
      <div className="flex items-center gap-2 font-medium">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: item.fill }}
        />
        <span>{item.displayLabel}</span>
      </div>
      <p className="mt-1 font-semibold tabular-nums">
        {formatCurrency(item.total, currencyCode, language)}
      </p>
      <p className="text-muted-foreground tabular-nums">{item.sharePercent}%</p>
    </div>
  )
}

interface CategorySpendChartProps {
  categoryBreakdown: CategoryExpenseSummary[]
  currencyCode: string
}

export function CategorySpendChart({
  categoryBreakdown,
  currencyCode,
}: CategorySpendChartProps) {
  const { language, t } = useLanguage()

  const chartData: CategoryDatum[] = categoryBreakdown.map((item, idx) => {
    const displayLabel =
      item.category === 'Uncategorized'
        ? t.common.uncategorized
        : isPartPurchaseCategory(item.category)
          ? t.expenses.partCategories[item.category]
          : item.category
    return {
      ...item,
      displayLabel,
      fill: CATEGORY_CHART_COLORS[idx % CATEGORY_CHART_COLORS.length],
    }
  })

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <CardTitle>{t.expenses.categoryChartTitle}</CardTitle>
        <CardDescription>{t.expenses.categoryChartDesc}</CardDescription>
      </CardHeader>
      <CardContent>
        {chartData.length === 0 ? (
          <p className="py-10 text-center text-xs text-muted-foreground">
            {t.expenses.noCategoryData}
          </p>
        ) : (
          <div className="grid items-center gap-6 sm:grid-cols-2">
            <div className="h-52 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="total"
                    nameKey="displayLabel"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={chartData.length > 1 ? 2 : 0}
                    stroke="none"
                    isAnimationActive={false}
                  />
                  <Tooltip
                    content={
                      <CategoryTooltip currencyCode={currencyCode} language={language} />
                    }
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-3">
              {chartData.map((item) => (
                <div key={item.category} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.fill }}
                      />
                      <span className="truncate">{item.displayLabel}</span>
                      <span className="shrink-0 font-normal text-muted-foreground">
                        ({item.count} · {t.expenses.avgShort}{' '}
                        {formatCurrency(item.average, currencyCode, language)})
                      </span>
                    </span>
                    <span className="shrink-0 font-medium text-foreground tabular-nums">
                      {formatCurrency(item.total, currencyCode, language)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(2, item.sharePercent))}%`,
                        backgroundColor: item.fill,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
