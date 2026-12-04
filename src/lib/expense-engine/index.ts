import type { MaintenanceRecord } from '@/types/domain'

export interface MonthlyExpenseSummary {
  month: string // YYYY-MM
  total: number
  count: number
}

export interface CategoryExpenseSummary {
  category: string
  total: number
  count: number
  average: number
  sharePercent: number
}

export interface CurrencyExpenseSummary {
  currencyCode: string
  totalAmount: number
  recordCount: number
  averageAmount: number | null
  monthlyTotals: MonthlyExpenseSummary[]
  categoryBreakdown: CategoryExpenseSummary[]
}

export interface ExpenseSummaryReport {
  currencies: string[]
  byCurrency: Record<string, CurrencyExpenseSummary>
  recordsWithoutCostCount: number
}

function roundCurrency(amount: number): number {
  return Math.round(amount * 100) / 100
}

export function calculateMaintenanceExpenses(
  records: MaintenanceRecord[],
  defaultCurrency = 'USD',
): ExpenseSummaryReport {
  const fallbackCurrency = defaultCurrency.trim().toUpperCase() || 'USD'
  const grouped = new Map<string, MaintenanceRecord[]>()
  let recordsWithoutCostCount = 0

  for (const record of records) {
    if (
      record.costAmount === null ||
      record.costAmount === undefined ||
      !Number.isFinite(record.costAmount) ||
      record.costAmount < 0
    ) {
      recordsWithoutCostCount += 1
      continue
    }

    const currency =
      record.currencyCode && record.currencyCode.trim().length > 0
        ? record.currencyCode.trim().toUpperCase()
        : fallbackCurrency

    const list = grouped.get(currency) ?? []
    list.push(record)
    grouped.set(currency, list)
  }

  const currencies = [...grouped.keys()].sort((a, b) => {
    if (a === fallbackCurrency) return -1
    if (b === fallbackCurrency) return 1
    return a.localeCompare(b)
  })

  const byCurrency: Record<string, CurrencyExpenseSummary> = {}

  for (const currency of currencies) {
    const currencyRecords = grouped.get(currency) ?? []
    let totalAmount = 0
    const monthMap = new Map<string, { total: number; count: number }>()
    const categoryMap = new Map<string, { total: number; count: number }>()

    for (const record of currencyRecords) {
      const amount = record.costAmount ?? 0
      totalAmount += amount

      const monthKey =
        /^\d{4}-\d{2}-\d{2}$/.test(record.serviceDate)
          ? record.serviceDate.slice(0, 7)
          : 'Unknown'
      const monthEntry = monthMap.get(monthKey) ?? { total: 0, count: 0 }
      monthEntry.total += amount
      monthEntry.count += 1
      monthMap.set(monthKey, monthEntry)

      const categoryKey =
        record.category && record.category.trim().length > 0
          ? record.category.trim()
          : 'Uncategorized'
      const catEntry = categoryMap.get(categoryKey) ?? { total: 0, count: 0 }
      catEntry.total += amount
      catEntry.count += 1
      categoryMap.set(categoryKey, catEntry)
    }

    const roundedTotal = roundCurrency(totalAmount)
    const recordCount = currencyRecords.length

    const monthlyTotals: MonthlyExpenseSummary[] = [...monthMap.entries()]
      .map(([month, data]) => ({
        month,
        total: roundCurrency(data.total),
        count: data.count,
      }))
      .sort((a, b) => (a.month < b.month ? 1 : -1))

    const categoryBreakdown: CategoryExpenseSummary[] = [...categoryMap.entries()]
      .map(([category, data]) => ({
        category,
        total: roundCurrency(data.total),
        count: data.count,
        average: roundCurrency(data.total / data.count),
        sharePercent:
          roundedTotal > 0 ? Math.round((data.total / roundedTotal) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category))

    byCurrency[currency] = {
      currencyCode: currency,
      totalAmount: roundedTotal,
      recordCount,
      averageAmount: recordCount > 0 ? roundCurrency(roundedTotal / recordCount) : null,
      monthlyTotals,
      categoryBreakdown,
    }
  }

  return {
    currencies,
    byCurrency,
    recordsWithoutCostCount,
  }
}
