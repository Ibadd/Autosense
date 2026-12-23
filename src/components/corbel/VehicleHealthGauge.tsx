import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { animate, m, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from 'motion/react'
import { ArrowRight } from 'lucide-react'
import { Delta, Land } from '@/components/corbel/CorbelPrimitives'
import { CORBEL_IN_OUT } from '@/components/corbel/motion'
import { useLanguage } from '@/features/preferences/useLanguage'
import type { MaintenanceSummaryCounts } from '@/lib/maintenance-engine'
import { calculateVehicleHealthScore } from '@/lib/maintenance-engine/healthScore'

const TICKS = 31
const GAUGE_ARC = 'M30 125 A90 90 0 0 1 210 125'
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const angle = Math.PI - (i / (TICKS - 1)) * Math.PI
  const r1 = 104
  const r2 = i % 5 === 0 ? 113 : 109
  return {
    x1: 120 + r1 * Math.cos(angle),
    y1: 125 - r1 * Math.sin(angle),
    x2: 120 + r2 * Math.cos(angle),
    y2: 125 - r2 * Math.sin(angle),
  }
})

interface VehicleHealthGaugeProps {
  counts: Pick<
    MaintenanceSummaryCounts,
    'upToDate' | 'dueSoon' | 'due' | 'overdue' | 'unknown' | 'inactive'
  >
  index?: number
  className?: string
}

export function VehicleHealthGauge({ counts, index = 1, className = '' }: VehicleHealthGaugeProps) {
  const { t } = useLanguage()
  const result = calculateVehicleHealthScore(counts)
  const id = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const mv = useMotionValue(reduce ? result.score : 0)
  const firstRun = useRef(true)

  useEffect(() => {
    if (reduce) {
      mv.set(result.score)
      return
    }
    const controls = animate(mv, result.score, {
      duration: 1.25,
      delay: firstRun.current ? 0.25 : 0,
      ease: CORBEL_IN_OUT,
    })
    firstRun.current = false
    return () => controls.stop()
  }, [result.score, reduce, mv])

  const pathLength = useTransform(mv, (x) => x / 100)
  const knobX = useTransform(mv, (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI))
  const knobY = useTransform(mv, (x) => 125 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI))
  const scoreText = useTransform(mv, (x) => String(Math.round(x)))

  const [litTick, setLitTick] = useState(
    reduce && result.score > 0 ? Math.round((result.score / 100) * (TICKS - 1)) : -1,
  )

  useMotionValueEvent(mv, 'change', (x) => {
    const next = x > 0.5 ? Math.round((x / 100) * (TICKS - 1)) : -1
    setLitTick((prev) => (prev === next ? prev : next))
  })

  const headline =
    result.tier === 'empty'
      ? t.dashboard.healthScoreEmptyTitle
      : result.tier === 'excellent'
        ? t.dashboard.healthScoreExcellent
        : result.tier === 'good'
          ? t.dashboard.healthScoreGood
          : result.tier === 'attention'
            ? t.dashboard.healthScoreAttention
            : t.dashboard.healthScoreCritical

  const detailText = result.hasSchedules
    ? `${result.healthyCount} ${t.dashboard.upToDateSuffix} · ${result.attentionCount} ${t.maintenance.filterAttention.toLowerCase()}`
    : t.dashboard.healthScoreEmptyDesc

  return (
    <Land
      i={index}
      label={t.dashboard.healthScoreTitle}
      className={`cb-ocean flex flex-col p-5 max-sm:p-4 ${className}`}
    >
      <header className="mb-3 flex min-h-7 items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold tracking-tight">
          {t.dashboard.healthScoreTitle}
        </h2>
        {result.hasSchedules ? (
          <Delta
            label={`${result.healthyCount}/${result.activeCount}`}
            down={result.overdueCount > 0}
          />
        ) : null}
      </header>

      <div className="relative mx-auto mt-1 w-full max-w-[270px]">
        <svg
          viewBox="0 0 240 136"
          className="block h-auto w-full overflow-visible"
          role="img"
          aria-label={`${t.dashboard.healthScoreTitle}: ${result.score} ${t.dashboard.healthScoreOf}`}
        >
          <defs>
            <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" style={{ stopColor: 'var(--cb-c2)' }} />
              <stop offset="0.55" style={{ stopColor: 'var(--cb-c1)' }} />
              <stop offset="1" style={{ stopColor: 'var(--cb-c4)' }} />
            </linearGradient>
          </defs>
          <g>
            {TICK_LINES.map((tick, idx) => (
              <line
                key={idx}
                x1={tick.x1}
                y1={tick.y1}
                x2={tick.x2}
                y2={tick.y2}
                stroke="var(--cb-primary)"
                strokeWidth={2}
                strokeLinecap="round"
                style={{ opacity: idx <= litTick ? 0.85 : 0.16, transition: 'opacity .2s' }}
              />
            ))}
          </g>
          <path
            d={GAUGE_ARC}
            fill="none"
            stroke="var(--cb-well)"
            strokeWidth={16}
            strokeLinecap="round"
          />
          <m.path
            d={GAUGE_ARC}
            fill="none"
            stroke={`url(#${id}g)`}
            strokeWidth={16}
            strokeLinecap="round"
            style={{ pathLength }}
          />
          <m.circle
            r={9.5}
            cx={knobX}
            cy={knobY}
            fill="var(--cb-surface)"
            stroke="var(--cb-primary)"
            strokeWidth={3}
          />
          <m.circle r={3.8} cx={knobX} cy={knobY} fill="var(--cb-primary)" />
        </svg>

        <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
          <m.b className="text-[36px] font-semibold leading-none tracking-[-0.035em] tabular-nums">
            {scoreText}
          </m.b>
          <small className="cb-faint text-xs">{t.dashboard.healthScoreOf}</small>
        </div>
      </div>

      <div className="mt-4 grid gap-1">
        <h3 className="text-sm font-semibold">{headline}</h3>
        <p className="cb-muted text-[12.5px]">{detailText}</p>
      </div>

      <Link
        to="/maintenance"
        className="mt-auto inline-flex items-center gap-1.5 self-start pt-4 text-[12.5px] font-semibold underline decoration-[var(--cb-line-2)] underline-offset-[3px] transition-colors hover:decoration-current"
      >
        <span>{t.dashboard.healthScoreCta}</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </Land>
  )
}
