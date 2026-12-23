import {
  useEffect,
  useId,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import { animate, m, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { ArrowUp } from 'lucide-react'
import {
  CORBEL_EASE,
  CORBEL_EXPO,
  CORBEL_IN_OUT,
  fillPercentFromBottom,
} from '@/components/corbel/motion'
import { cn } from '@/lib/utils'

/** Smoothly counts a number to its target value through a formatter. */
export function Count({
  value,
  format,
  duration = 0.9,
  delay = 0,
  className,
}: {
  value: number
  format: (n: number) => string
  duration?: number
  delay?: number
  className?: string
}) {
  const reduce = useReducedMotion()
  const mv = useMotionValue(reduce ? value : 0)
  const text = useTransform(mv, (v) => format(v))

  useEffect(() => {
    if (reduce) {
      mv.set(value)
      return
    }
    const controls = animate(mv, value, {
      duration,
      delay,
      ease: [0.33, 1, 0.68, 1],
    })
    return () => controls.stop()
  }, [value, duration, delay, reduce, mv])

  return <m.span className={className}>{text}</m.span>
}

export function Delta({
  label,
  down = false,
  className,
}: {
  label: string
  down?: boolean
  className?: string
}) {
  return (
    <span className={cn('cb-delta', down && 'is-down', className)}>
      <ArrowUp className="h-3 w-3 shrink-0" strokeWidth={2.4} aria-hidden="true" />
      <span>{label}</span>
    </span>
  )
}

export interface SegmentedItem<T extends string> {
  id: T
  label: string
  icon?: ReactNode
  count?: number
}

/** Corbel pill segmented control with smooth layoutId indicator. */
export function Segmented<T extends string>({
  items,
  value,
  onChange,
  label,
  small = false,
  tabs = false,
  layoutGroupId,
  className,
}: {
  items: readonly SegmentedItem<T>[]
  value: T
  onChange: (value: T, triggerEl?: HTMLButtonElement | null) => void
  label: string
  small?: boolean
  tabs?: boolean
  layoutGroupId?: string
  className?: string
}) {
  const autoId = useId()
  const pillId = layoutGroupId ?? `cb-seg-${autoId}`
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === value),
  )

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const nextIndex =
      (activeIndex + (event.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length
    const nextItem = items[nextIndex]
    if (!nextItem) return
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button')
    const targetButton = buttons[nextIndex] ?? null
    onChange(nextItem.id, targetButton)
    targetButton?.focus()
  }

  return (
    <div
      role={tabs ? 'tablist' : 'group'}
      aria-label={label}
      onKeyDown={handleKeyDown}
      className={cn(
        'cb-well relative inline-grid auto-cols-fr grid-flow-col rounded-full p-[3px]',
        className,
      )}
    >
      {items.map((item) => {
        const isActive = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            role={tabs ? 'tab' : undefined}
            aria-selected={tabs ? isActive : undefined}
            aria-pressed={tabs ? undefined : isActive}
            tabIndex={tabs && !isActive ? -1 : 0}
            onClick={(event) => onChange(item.id, event.currentTarget)}
            className={cn(
              'relative z-[1] inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
              small ? 'h-7 px-2.5 text-xs' : 'h-8 px-3.5 text-[12.5px]',
              isActive ? 'text-[var(--cb-text)]' : 'cb-muted hover:text-[var(--cb-text)]',
            )}
          >
            {isActive ? (
              <m.span
                layoutId={pillId}
                aria-hidden="true"
                className="absolute inset-0 -z-[1] rounded-full bg-[var(--cb-glass-3)] shadow-[0_2px_8px_rgba(20,40,56,.1)] dark:bg-white/15"
                transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }}
              />
            ) : null}
            {item.icon}
            <span className="truncate">{item.label}</span>
            {item.count !== undefined ? (
              <span
                className={cn(
                  'min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-[18px]',
                  isActive
                    ? 'bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]'
                    : 'cb-well cb-faint',
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

/** Letters ride up out of a per-word mask (Corbel RiseTitle). */
export function RiseTitle({
  text,
  className,
}: {
  text: string
  className?: string
}) {
  const reduce = useReducedMotion()
  const baseClassName = cn(
    'text-2xl font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-[28px]',
    className,
  )

  if (reduce) {
    return (
      <h1 aria-label={text} className={baseClassName}>
        {text}
      </h1>
    )
  }

  const words = text.split(' ')
  let charIndex = 0

  return (
    <h1 aria-label={text} className={baseClassName}>
      {words.map((word, wi) => (
        <span key={`${text}-${wi}`} aria-hidden="true">
          <span className="inline-block overflow-hidden pb-[0.08em] align-top -mb-[0.08em]">
            {[...word].map((ch, ci) => {
              const delay = Math.min(charIndex++, 24) * 0.02
              return (
                <m.span
                  key={`${wi}-${ci}`}
                  className="inline-block"
                  initial={{ y: '110%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.8, ease: CORBEL_EXPO, delay }}
                >
                  {ch}
                </m.span>
              )
            })}
          </span>
          {wi < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </h1>
  )
}

/** Staggered entrance card wrapper in reading order. */
export function Land({
  i = 0,
  className = '',
  children,
  as = 'section',
  label,
}: {
  i?: number
  className?: string
  children: ReactNode
  as?: 'section' | 'div'
  label?: string
}) {
  const reduce = useReducedMotion()
  const Comp = as === 'section' ? m.section : m.div
  const clampedIndex = Math.min(Math.max(0, i), 8)
  return (
    <Comp
      aria-label={label}
      className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.985 }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: reduce ? 0.2 : 0.75,
        ease: CORBEL_EXPO,
        delay: reduce ? 0 : 0.04 + clampedIndex * 0.055,
      }}
    >
      {children}
    </Comp>
  )
}

export type KpiTone = 'sky' | 'mint' | 'lemon' | 'coral'

export function KpiTile({
  i,
  tone,
  label,
  valueNode,
  metaNode,
  actionLabel,
  onAction,
  visual,
}: {
  i: number
  tone: KpiTone
  label: string
  valueNode: ReactNode
  metaNode: ReactNode
  actionLabel?: string
  onAction?: () => void
  visual?: ReactNode
}) {
  return (
    <m.article
      className={cn(
        'cb-tile grid min-w-0 gap-3 px-5 pb-4 pt-[18px] max-sm:gap-2 max-sm:p-4',
        `cb-${tone}`,
      )}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: CORBEL_EASE, delay: 0.05 + i * 0.055 }}
      whileHover={{ y: -2, transition: { duration: 0.25, ease: CORBEL_EASE } }}
    >
      <h2 className="cb-muted truncate text-[12.5px] font-semibold tracking-tight">{label}</h2>
      <div className="flex items-end justify-between gap-3">
        <div className="grid min-w-0 gap-1.5">
          <div className="truncate text-[24px] font-semibold leading-[1.12] tracking-[-0.025em] tabular-nums sm:text-[26px]">
            {valueNode}
          </div>
          <div className="cb-faint flex flex-wrap items-center gap-1.5 text-[12px] tabular-nums">
            {metaNode}
          </div>
        </div>
        {visual ? (
          <div
            className="hidden h-11 w-[78px] flex-none items-end justify-end sm:flex"
            aria-hidden="true"
          >
            {visual}
          </div>
        ) : null}
      </div>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="cb-muted inline-flex w-full items-center gap-1.5 border-t border-dashed border-[var(--cb-line-2)] pt-2.5 text-left text-[12.5px] font-semibold underline decoration-[var(--cb-line-2)] underline-offset-[3px] transition-colors hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current/60"
        >
          {actionLabel}
        </button>
      ) : null}
    </m.article>
  )
}

export function MiniBars({ values, delay = 0.2 }: { values: number[]; delay?: number }) {
  const safeValues = values.length > 0 ? values : [0, 0, 0]
  const max = Math.max(...safeValues, 1)
  return (
    <span className="flex h-[40px] items-stretch gap-[5px]">
      {safeValues.map((v, idx) => (
        <span key={idx} className="cb-well relative w-[12px] overflow-hidden rounded-[5px]">
          <m.span
            className="absolute inset-0 rounded-[5px]"
            style={{
              background: idx === safeValues.length - 1 ? 'var(--cb-primary)' : 'var(--cb-c2)',
            }}
            initial={{ y: '100%' }}
            animate={{ y: `${fillPercentFromBottom(Math.max(v, max * 0.08), max)}%` }}
            transition={{ duration: 0.75, ease: CORBEL_EXPO, delay: delay + idx * 0.06 }}
          />
        </span>
      ))}
    </span>
  )
}

export function Spark({ values, delay = 0.2 }: { values: number[]; delay?: number }) {
  const id = useId().replace(/:/g, '')
  const pts = values.length >= 2 ? values : [0, 0]
  const minVal = Math.min(...pts)
  const maxVal = Math.max(...pts)
  const span = maxVal - minVal || 1
  const xy = pts.map(
    (v, i) => [4 + (i / (pts.length - 1)) * 72, 34 - ((v - minVal) / span) * 26] as const,
  )
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const end = xy[xy.length - 1] ?? [76, 20]

  return (
    <svg viewBox="0 0 80 40" className="h-10 w-[78px] overflow-visible">
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--cb-c1)', stopOpacity: 0.28 }} />
          <stop offset="1" style={{ stopColor: 'var(--cb-c1)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <m.path
        d={`${line} L76 40 L4 40 Z`}
        fill={`url(#${id}g)`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, delay: delay + 0.25 }}
      />
      <m.path
        d={line}
        fill="none"
        stroke="var(--cb-c1)"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: CORBEL_IN_OUT, delay }}
      />
      <m.circle
        cx={end[0]}
        cy={end[1]}
        r={3}
        fill="var(--cb-surface)"
        stroke="var(--cb-c1)"
        strokeWidth={2.2}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.4, ease: CORBEL_EASE, delay: delay + 0.7 }}
      />
    </svg>
  )
}

export function MiniRing({ share, delay = 0.2 }: { share: number; delay?: number }) {
  const clamped = Math.max(0, Math.min(1, share))
  return (
    <span className="relative h-[44px] w-[44px]">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
        <circle cx="22" cy="22" r="17" fill="none" strokeWidth={5} stroke="var(--cb-well)" />
        <m.circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={5}
          stroke="var(--cb-c3)"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: clamped }}
          transition={{ duration: 0.95, ease: CORBEL_IN_OUT, delay }}
        />
      </svg>
      <b className="absolute inset-0 grid place-items-center text-[11px] font-semibold tabular-nums">
        <Count value={clamped * 100} format={(n) => `${Math.round(n)}%`} duration={0.95} delay={delay} />
      </b>
    </span>
  )
}

export function Equaliser({ values, delay = 0.2 }: { values: number[]; delay?: number }) {
  const safe = values.length > 0 ? values : [0.2, 0.4, 0.3, 0.5, 0.6, 0.4]
  return (
    <span className="flex h-[40px] items-stretch gap-[3px]">
      {safe.map((v, idx) => (
        <span key={idx} className="cb-well relative w-[5px] overflow-hidden rounded-[3px]">
          <m.span
            className="absolute inset-0 rounded-[3px]"
            style={{
              background: idx === safe.length - 1 ? 'var(--cb-primary)' : 'var(--cb-c2)',
            }}
            initial={{ y: '100%' }}
            animate={{ y: `${fillPercentFromBottom(Math.max(v, 0.12), 1)}%` }}
            transition={{ duration: 0.7, ease: CORBEL_EXPO, delay: delay + idx * 0.035 }}
          />
        </span>
      ))}
    </span>
  )
}
