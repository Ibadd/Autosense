import { useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { m } from 'motion/react'
import { Count, Land, Segmented } from '@/components/corbel/CorbelPrimitives'
import { CORBEL_EXPO, fillPercentFromBottom } from '@/components/corbel/motion'
import { useLanguage } from '@/features/preferences/useLanguage'
import type {
  ExpenseSourceFilter,
  UnifiedMonthlyExpenseSummary,
} from '@/lib/expense-engine'
import { formatCurrency, formatMonth } from '@/lib/format'

interface HatchedSpendChartProps {
  monthlyTotals: UnifiedMonthlyExpenseSummary[]
  currencyCode: string
  maxMonths?: number
  index?: number
  className?: string
  action?: React.ReactNode
}

function formatCompactMoney(amount: number, currencyCode: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currencyCode,
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(amount)
  } catch {
    return `${currencyCode} ${Math.round(amount)}`
  }
}

function getMonthAmount(
  entry: UnifiedMonthlyExpenseSummary,
  source: ExpenseSourceFilter,
): number {
  if (source === 'workshop') return entry.workshopTotal
  if (source === 'self_purchased') return entry.selfPurchasedTotal
  return entry.total
}

function getMonthCount(
  entry: UnifiedMonthlyExpenseSummary,
  source: ExpenseSourceFilter,
): number {
  if (source === 'workshop') return entry.workshopCount
  if (source === 'self_purchased') return entry.selfPurchasedCount
  return entry.count
}

export function HatchedSpendChart({
  monthlyTotals,
  currencyCode,
  maxMonths = 12,
  index = 2,
  className = '',
  action,
}: HatchedSpendChartProps) {
  const { language, t } = useLanguage()
  const locale = language === 'id' ? 'id-ID' : 'en-US'
  const [source, setSource] = useState<ExpenseSourceFilter>('all')

  const chronological = useMemo(() => {
    const valid = monthlyTotals.filter((entry) => /^\d{4}-\d{2}$/.test(entry.month))
    const sorted = [...valid].sort((a, b) => a.month.localeCompare(b.month))
    return sorted.slice(-maxMonths)
  }, [monthlyTotals, maxMonths])

  const defaultIndex = Math.max(0, chronological.length - 1)
  const [pinnedIndex, setPinnedIndex] = useState<number>(defaultIndex)
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([])

  const safePinned = Math.min(pinnedIndex, Math.max(0, chronological.length - 1))
  const activeIndex =
    hoveredIndex !== null && hoveredIndex < chronological.length ? hoveredIndex : safePinned

  const values = useMemo(
    () => chronological.map((entry) => getMonthAmount(entry, source)),
    [chronological, source],
  )

  const totalSpend = useMemo(() => values.reduce((sum, v) => sum + v, 0), [values])
  const avgSpend = values.length > 0 ? totalSpend / values.length : 0
  const maxVal = useMemo(() => {
    const peak = Math.max(...values, 0)
    return peak > 0 ? peak * 1.15 : 100
  }, [values])

  const activeEntry = chronological[activeIndex] ?? null
  const activeValue = activeEntry ? getMonthAmount(activeEntry, source) : 0
  const activeCount = activeEntry ? getMonthCount(activeEntry, source) : 0

  const handleKeyDown =
    (idx: number) => (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      const len = chronological.length
      if (len === 0) return
      const next =
        event.key === 'ArrowRight'
          ? Math.min(len - 1, idx + 1)
          : event.key === 'ArrowLeft'
            ? Math.max(0, idx - 1)
            : event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? len - 1
                : -1
      if (next < 0 || next === idx) return
      event.preventDefault()
      setPinnedIndex(next)
      setHoveredIndex(null)
      buttonRefs.current[next]?.focus()
    }

  const colCount = Math.max(chronological.length, 1)

  return (
    <Land
      i={index}
      label={t.dashboard.monthlySpendChartTitle}
      className={`cb-pane flex flex-col p-5 max-sm:p-4 ${className}`}
    >
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="text-[15px] font-semibold tracking-tight">
              {t.dashboard.monthlySpendChartTitle}
            </h2>
            <span className="cb-faint text-[12.5px] tabular-nums">
              {formatCurrency(totalSpend, currencyCode, language)}
            </span>
          </div>
          <p className="cb-muted mt-0.5 text-xs">{t.dashboard.monthlySpendChartDesc}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            small
            label={t.expenses.sourceFilterLabel}
            layoutGroupId="hatched-spend-source"
            value={source}
            onChange={setSource}
            items={[
              { id: 'all', label: t.expenses.sourceAll },
              { id: 'workshop', label: t.expenses.sourceWorkshop },
              { id: 'self_purchased', label: t.expenses.sourceSelfPurchased },
            ]}
          />
          {action}
        </div>
      </header>

      {chronological.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-[var(--cb-line-2)] px-4 py-12 text-center text-sm cb-muted">
          {t.dashboard.noCostsYet}
        </div>
      ) : (
        <div className="relative pb-7 pt-2">
          {/* Active month dark floating summary pill */}
          {activeEntry ? (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="cb-tip inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-3.5 py-2 text-xs">
                <span className="font-semibold">
                  {formatMonth(activeEntry.month, language)}
                </span>
                <span className="font-semibold tabular-nums">
                  <Count
                    value={activeValue}
                    format={(n) => formatCurrency(Math.round(n), currencyCode, language)}
                    duration={0.45}
                  />
                </span>
                <span className="opacity-75 tabular-nums">
                  {activeCount}{' '}
                  {activeCount === 1 ? t.expenses.itemSingular : t.expenses.itemPlural}
                </span>
              </div>
              <span className="rounded-full bg-[var(--cb-sea-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--cb-sea)] tabular-nums">
                {t.dashboard.monthlyAvgLabel}{' '}
                {formatCompactMoney(avgSpend, currencyCode, locale)}
              </span>
            </div>
          ) : null}

          <div className="relative h-[200px] sm:h-[220px]">
            {/* Y-axis dashed grid lines */}
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((row) => {
                const tickValue = maxVal * (1 - row / 4)
                return (
                  <div key={row} className="relative h-0 pl-12 sm:pl-14">
                    <span className="block border-t border-dashed border-[var(--cb-line-2)]" />
                    <span className="cb-faint absolute left-0 -top-2 w-11 truncate text-right text-[10.5px] tabular-nums sm:w-12">
                      {tickValue < 1 ? '0' : formatCompactMoney(tickValue, currencyCode, locale)}
                    </span>
                  </div>
                )
              })}
            </div>

            {/* Dashed average line */}
            {avgSpend > 0 ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-12 right-0 z-[2] border-t-[1.5px] border-dashed border-[var(--cb-c4)] transition-[top] duration-500 sm:left-14"
                style={{ top: `${fillPercentFromBottom(avgSpend, maxVal)}%` }}
              />
            ) : null}

            {/* Bars */}
            <div
              role="group"
              aria-label={t.dashboard.monthlySpendChartTitle}
              className="absolute inset-y-0 left-12 right-0 grid gap-1.5 sm:left-14 sm:gap-2"
              style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
              onPointerLeave={() => setHoveredIndex(null)}
            >
              {chronological.map((entry, idx) => {
                const value = values[idx] ?? 0
                const isSelected = idx === activeIndex
                const fillTop = fillPercentFromBottom(value, maxVal)
                const shortLabel = formatMonth(entry.month, language).split(' ')[0] ?? entry.month

                return (
                  <button
                    key={entry.month}
                    ref={(el) => {
                      buttonRefs.current[idx] = el
                    }}
                    type="button"
                    tabIndex={idx === safePinned ? 0 : -1}
                    aria-pressed={isSelected}
                    aria-label={`${formatMonth(entry.month, language)}: ${formatCurrency(value, currencyCode, language)}`}
                    onPointerEnter={() => setHoveredIndex(idx)}
                    onFocus={() => setHoveredIndex(idx)}
                    onBlur={() => setHoveredIndex(null)}
                    onClick={() => {
                      setPinnedIndex(idx)
                      setHoveredIndex(idx)
                    }}
                    onKeyDown={handleKeyDown(idx)}
                    className="group relative flex h-full min-w-0 justify-center rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    <span className="relative h-full w-full max-w-[30px] overflow-hidden rounded-full">
                      <m.span
                        className={`absolute inset-0 rounded-full ${isSelected ? 'cb-lens' : 'cb-hatch'}`}
                        initial={{ y: '100%' }}
                        animate={{ y: `${value > 0 ? Math.min(92, fillTop) : 100}%` }}
                        transition={{
                          duration: 0.65,
                          ease: CORBEL_EXPO,
                          delay: Math.min(0.3, idx * 0.03),
                        }}
                      >
                        {isSelected && value > 0 ? (
                          <span className="absolute left-1/2 top-[7px] -ml-[4px] h-2 w-2 rounded-full bg-white shadow-[0_0_0_3px_rgba(255,255,255,.3)]" />
                        ) : null}
                      </m.span>
                    </span>

                    <span
                      className={`absolute -bottom-6 max-w-full truncate text-[10.5px] transition-colors ${
                        isSelected ? 'font-semibold text-[var(--cb-text)]' : 'cb-faint'
                      }`}
                    >
                      {shortLabel}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </Land>
  )
}
