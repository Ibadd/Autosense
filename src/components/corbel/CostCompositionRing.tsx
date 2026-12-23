import { useState } from 'react'
import { m } from 'motion/react'
import { Count, Land } from '@/components/corbel/CorbelPrimitives'
import { CORBEL_EASE, CORBEL_IN_OUT } from '@/components/corbel/motion'
import { useLanguage } from '@/features/preferences/useLanguage'
import { formatCurrency } from '@/lib/format'

interface CostCompositionRingProps {
  workshopTotal: number
  selfPurchasedTotal: number
  workshopCount: number
  selfPurchasedCount: number
  currencyCode: string
  index?: number
  className?: string
}

const GAP = 1.6

export function CostCompositionRing({
  workshopTotal,
  selfPurchasedTotal,
  workshopCount,
  selfPurchasedCount,
  currencyCode,
  index = 3,
  className = '',
}: CostCompositionRingProps) {
  const { language, t } = useLanguage()
  const [focused, setFocused] = useState<number>(-1)

  const total = workshopTotal + selfPurchasedTotal
  const parts = [
    {
      id: 'workshop',
      label: t.expenses.sourceWorkshop,
      value: workshopTotal,
      count: workshopCount,
      color: 'var(--cb-c1)',
    },
    {
      id: 'self_purchased',
      label: t.expenses.sourceSelfPurchased,
      value: selfPurchasedTotal,
      count: selfPurchasedCount,
      color: 'var(--cb-c3)',
    },
  ]

  let acc = 0
  const segments = parts.map((part) => {
    const share = total > 0 ? (part.value / total) * 100 : 0
    const seg = { start: acc, len: share }
    acc += share
    return seg
  })

  const dominantIndex = workshopTotal >= selfPurchasedTotal ? 0 : 1
  const activeIdx = focused < 0 ? dominantIndex : focused
  const activePart = parts[activeIdx]
  const activePct = total > 0 && activePart ? (activePart.value / total) * 100 : 0

  return (
    <Land
      i={index}
      label={t.dashboard.costCompositionTitle}
      className={`cb-pane flex flex-col p-5 max-sm:p-4 ${className}`}
    >
      <header className="mb-3.5 flex min-h-7 flex-col gap-0.5">
        <h2 className="text-[15px] font-semibold tracking-tight">
          {t.dashboard.costCompositionTitle}
        </h2>
        <p className="cb-muted text-xs">{t.dashboard.costCompositionDesc}</p>
      </header>

      {total <= 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-[var(--cb-line-2)] px-4 py-10 text-center text-sm cb-muted">
          {t.dashboard.costCompositionEmpty}
        </div>
      ) : (
        <div className="grid flex-1 grid-cols-1 items-center gap-4 sm:grid-cols-[minmax(0,1fr)_156px]">
          <div className="min-w-0">
            <p className="truncate text-[24px] font-semibold leading-[1.12] tracking-[-0.025em] tabular-nums">
              {formatCurrency(total, currencyCode, language)}
            </p>
            <ul className="m-0 mt-3.5 grid list-none gap-1 p-0">
              {parts.map((part, idx) => {
                const pct = total > 0 ? Math.round((part.value / total) * 100) : 0
                return (
                  <li key={part.id}>
                    <button
                      type="button"
                      aria-pressed={focused === idx}
                      onPointerEnter={() => setFocused(idx)}
                      onPointerLeave={() => setFocused(-1)}
                      onFocus={() => setFocused(idx)}
                      onBlur={() => setFocused(-1)}
                      onClick={() => setFocused((prev) => (prev === idx ? -1 : idx))}
                      className={`-ml-2 flex w-[calc(100%+8px)] items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left transition-[background-color,opacity] duration-200 hover:bg-[var(--cb-well)] ${
                        focused >= 0 && focused !== idx ? 'opacity-45' : ''
                      }`}
                    >
                      <i
                        className="h-2.5 w-2.5 flex-none rounded-[3px]"
                        style={{ background: part.color }}
                      />
                      <span className="cb-muted min-w-0 flex-1 truncate text-[12.5px]">
                        {part.label} ({part.count})
                      </span>
                      <b className="shrink-0 text-[12.5px] font-semibold tabular-nums">
                        {formatCurrency(part.value, currencyCode, language)}
                      </b>
                      <span className="cb-faint shrink-0 text-[11px] tabular-nums">{pct}%</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="relative mx-auto aspect-square w-[152px]">
            <svg
              viewBox="0 0 160 160"
              className="block h-full w-full overflow-visible"
              role="img"
              aria-label={t.dashboard.costCompositionTitle}
            >
              <circle
                cx="80"
                cy="80"
                r="62"
                fill="none"
                stroke="var(--cb-well)"
                strokeWidth={20}
              />
              {segments.map((seg, idx) => {
                const len = seg.len > 0 ? Math.max(0.5, seg.len - (parts.filter((p) => p.value > 0).length > 1 ? GAP : 0)) : 0
                return (
                  <m.circle
                    key={parts[idx]?.id ?? idx}
                    cx="80"
                    cy="80"
                    r="62"
                    fill="none"
                    strokeWidth={20}
                    stroke={parts[idx]?.color ?? 'var(--cb-c1)'}
                    className="cursor-pointer"
                    onPointerEnter={() => setFocused(idx)}
                    onPointerLeave={() => setFocused(-1)}
                    initial={{ pathLength: 0, rotate: -90 }}
                    animate={{
                      pathLength: len / 100,
                      rotate: -90 + (seg.start + (len > 0 ? GAP / 2 : 0)) * 3.6,
                      opacity: focused < 0 || focused === idx ? 1 : 0.35,
                      scale: focused === idx ? 1.04 : 1,
                    }}
                    transition={{
                      pathLength: { duration: 0.9, ease: CORBEL_IN_OUT, delay: 0.15 + idx * 0.12 },
                      rotate: { duration: 0.9, ease: CORBEL_IN_OUT, delay: 0.15 + idx * 0.12 },
                      default: { duration: 0.3, ease: CORBEL_EASE },
                    }}
                    style={{ originX: '50%', originY: '50%' }}
                  />
                )
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <b className="text-[24px] font-semibold leading-[1.1] tracking-[-0.03em] tabular-nums">
                <Count value={activePct} format={(n) => `${Math.round(n)}%`} duration={0.55} />
              </b>
              <small className="cb-faint max-w-[96px] truncate text-[11px]">
                {activePart?.label}
              </small>
            </div>
          </div>
        </div>
      )}
    </Land>
  )
}
