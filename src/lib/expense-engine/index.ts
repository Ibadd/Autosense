import type {
  MaintenanceRecord,
  OfflineMutationStatus,
  PartPurchase,
} from '@/types/domain'

export type ExpenseSource = 'workshop' | 'self_purchased'
export type ExpenseSourceFilter = 'all' | ExpenseSource

export interface UnifiedExpenseItem {
  id: string
  source: ExpenseSource
  date: string
  title: string
  category: string | null
  vendorOrWorkshop: string | null
  amount: number | null
  currencyCode: string | null
  notes: string | null
  description?: string | null
  brandOrPartNumber?: string | null
  quantity?: number
  unitPrice?: number
  receiptPath: string | null
  linkedServiceRecordId?: string | null
  createdAt: string
  pendingSyncStatus?: OfflineMutationStatus
  offlineMutationId?: string
  originalRecord?: MaintenanceRecord
  originalPartPurchase?: PartPurchase
}

export interface MonthlyExpenseSummary {
  month: string // YYYY-MM
  total: number
  count: number
}

export interface UnifiedMonthlyExpenseSummary extends MonthlyExpenseSummary {
  workshopTotal: number
  selfPurchasedTotal: number
  workshopCount: number
  selfPurchasedCount: number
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

export interface CurrencyUnifiedExpenseSummary {
  currencyCode: string
  totalAmount: number
  workshopTotal: number
  selfPurchasedTotal: number
  workshopSharePercent: number
  selfPurchasedSharePercent: number
  recordCount: number
  workshopCount: number
  selfPurchasedCount: number
  averageAmount: number | null
  monthlyTotals: UnifiedMonthlyExpenseSummary[]
  categoryBreakdown: CategoryExpenseSummary[]
}

export interface UnifiedExpenseSummaryReport {
  currencies: string[]
  byCurrency: Record<string, CurrencyUnifiedExpenseSummary>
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

export function buildUnifiedExpenses(
  records: MaintenanceRecord[],
  partPurchases: PartPurchase[],
): UnifiedExpenseItem[] {
  const workshopItems: UnifiedExpenseItem[] = records.map((record) => ({
    id: `workshop:${record.id}`,
    source: 'workshop',
    date: record.serviceDate,
    title: record.title,
    category: record.category,
    vendorOrWorkshop: record.workshopName,
    amount: record.costAmount,
    currencyCode: record.currencyCode,
    notes: record.notes,
    description: record.description,
    receiptPath: record.receiptPath,
    createdAt: record.createdAt,
    pendingSyncStatus: record.pendingSyncStatus,
    offlineMutationId: record.offlineMutationId,
    originalRecord: record,
  }))

  const selfPurchasedItems: UnifiedExpenseItem[] = partPurchases.map((purchase) => ({
    id: `self:${purchase.id}`,
    source: 'self_purchased',
    date: purchase.purchaseDate,
    title: purchase.itemName,
    category: purchase.category,
    vendorOrWorkshop: purchase.vendorOrStore,
    amount: purchase.totalCost,
    currencyCode: purchase.currencyCode,
    notes: purchase.notes,
    brandOrPartNumber: purchase.brandOrPartNumber,
    quantity: purchase.quantity,
    unitPrice: purchase.unitPrice,
    receiptPath: purchase.receiptUrl,
    linkedServiceRecordId: purchase.linkedServiceRecordId,
    createdAt: purchase.createdAt,
    pendingSyncStatus: purchase.pendingSyncStatus,
    offlineMutationId: purchase.offlineMutationId,
    originalPartPurchase: purchase,
  }))

  return [...workshopItems, ...selfPurchasedItems].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    return a.createdAt < b.createdAt ? 1 : -1
  })
}

export function calculateUnifiedExpenses(
  items: UnifiedExpenseItem[],
  defaultCurrency = 'USD',
): UnifiedExpenseSummaryReport {
  const fallbackCurrency = defaultCurrency.trim().toUpperCase() || 'USD'
  const grouped = new Map<string, UnifiedExpenseItem[]>()
  let recordsWithoutCostCount = 0

  for (const item of items) {
    if (
      item.amount === null ||
      item.amount === undefined ||
      !Number.isFinite(item.amount) ||
      item.amount < 0
    ) {
      recordsWithoutCostCount += 1
      continue
    }

    const currency =
      item.currencyCode && item.currencyCode.trim().length > 0
        ? item.currencyCode.trim().toUpperCase()
        : fallbackCurrency

    const list = grouped.get(currency) ?? []
    list.push(item)
    grouped.set(currency, list)
  }

  const currencies = [...grouped.keys()].sort((a, b) => {
    if (a === fallbackCurrency) return -1
    if (b === fallbackCurrency) return 1
    return a.localeCompare(b)
  })

  const byCurrency: Record<string, CurrencyUnifiedExpenseSummary> = {}

  for (const currency of currencies) {
    const currencyItems = grouped.get(currency) ?? []
    let totalAmount = 0
    let workshopTotal = 0
    let selfPurchasedTotal = 0
    let workshopCount = 0
    let selfPurchasedCount = 0

    const monthMap = new Map<
      string,
      {
        total: number
        workshopTotal: number
        selfPurchasedTotal: number
        count: number
        workshopCount: number
        selfPurchasedCount: number
      }
    >()
    const categoryMap = new Map<string, { total: number; count: number }>()

    for (const item of currencyItems) {
      const amount = item.amount ?? 0
      totalAmount += amount

      if (item.source === 'workshop') {
        workshopTotal += amount
        workshopCount += 1
      } else {
        selfPurchasedTotal += amount
        selfPurchasedCount += 1
      }

      const monthKey = /^\d{4}-\d{2}-\d{2}$/.test(item.date)
        ? item.date.slice(0, 7)
        : 'Unknown'
      const monthEntry = monthMap.get(monthKey) ?? {
        total: 0,
        workshopTotal: 0,
        selfPurchasedTotal: 0,
        count: 0,
        workshopCount: 0,
        selfPurchasedCount: 0,
      }
      monthEntry.total += amount
      monthEntry.count += 1
      if (item.source === 'workshop') {
        monthEntry.workshopTotal += amount
        monthEntry.workshopCount += 1
      } else {
        monthEntry.selfPurchasedTotal += amount
        monthEntry.selfPurchasedCount += 1
      }
      monthMap.set(monthKey, monthEntry)

      const categoryKey =
        item.category && item.category.trim().length > 0
          ? item.category.trim()
          : 'Uncategorized'
      const catEntry = categoryMap.get(categoryKey) ?? { total: 0, count: 0 }
      catEntry.total += amount
      catEntry.count += 1
      categoryMap.set(categoryKey, catEntry)
    }

    const roundedTotal = roundCurrency(totalAmount)
    const roundedWorkshopTotal = roundCurrency(workshopTotal)
    const roundedSelfPurchasedTotal = roundCurrency(selfPurchasedTotal)
    const recordCount = currencyItems.length

    const monthlyTotals: UnifiedMonthlyExpenseSummary[] = [...monthMap.entries()]
      .map(([month, data]) => ({
        month,
        total: roundCurrency(data.total),
        workshopTotal: roundCurrency(data.workshopTotal),
        selfPurchasedTotal: roundCurrency(data.selfPurchasedTotal),
        count: data.count,
        workshopCount: data.workshopCount,
        selfPurchasedCount: data.selfPurchasedCount,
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
      workshopTotal: roundedWorkshopTotal,
      selfPurchasedTotal: roundedSelfPurchasedTotal,
      workshopSharePercent:
        roundedTotal > 0 ? Math.round((roundedWorkshopTotal / roundedTotal) * 1000) / 10 : 0,
      selfPurchasedSharePercent:
        roundedTotal > 0
          ? Math.round((roundedSelfPurchasedTotal / roundedTotal) * 1000) / 10
          : 0,
      recordCount,
      workshopCount,
      selfPurchasedCount,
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
