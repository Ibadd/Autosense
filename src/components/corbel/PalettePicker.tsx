import { useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { Check } from 'lucide-react'
import { CORBEL_EASE } from '@/components/corbel/motion'
import type { CorbelPalette } from '@/features/preferences/useTheme'

interface PaletteOption {
  id: CorbelPalette
  swatches: [string, string, string, string]
}

const PALETTE_OPTIONS: readonly PaletteOption[] = [
  { id: 'mono', swatches: ['#121212', '#ffffff', '#e2e2de', '#8e8e89'] },
  { id: 'ocean', swatches: ['#173f5f', '#9fcbef', '#9fdce0', '#2a6f9a'] },
  { id: 'sage', swatches: ['#234a3a', '#bfe0c4', '#ece2a8', '#2f6b4f'] },
  { id: 'pastel', swatches: ['#1f4d6a', '#a9d2f1', '#a7e1ca', '#f6b4a3'] },
]

interface PalettePickerProps {
  value: CorbelPalette
  onChange: (palette: CorbelPalette) => void
  labels: Record<CorbelPalette, string>
  ariaLabelledBy?: string
}

export function PalettePicker({
  value,
  onChange,
  labels,
  ariaLabelledBy,
}: PalettePickerProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (index: number) => (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (!step) return
    event.preventDefault()
    const nextIndex = (index + step + PALETTE_OPTIONS.length) % PALETTE_OPTIONS.length
    const next = PALETTE_OPTIONS[nextIndex]
    if (!next) return
    onChange(next.id)
    refs.current[nextIndex]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-labelledby={ariaLabelledBy}
      aria-label={ariaLabelledBy ? undefined : 'Color palette'}
      className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4"
    >
      {PALETTE_OPTIONS.map((option, index) => {
        const selected = option.id === value
        return (
          <button
            key={option.id}
            ref={(el) => {
              refs.current[index] = el
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.id)}
            onKeyDown={onKeyDown(index)}
            className={`relative flex min-h-[44px] items-center gap-2.5 rounded-[14px] p-2 pr-3 text-[13px] font-semibold transition-[background-color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 ${
              selected
                ? 'bg-[var(--cb-glass-3)] text-[var(--cb-text)] shadow-[inset_0_0_0_1.5px_var(--cb-text)]'
                : 'bg-[var(--cb-glass-2)] text-[var(--cb-text)] shadow-[inset_0_0_0_1px_var(--cb-line-2)] hover:bg-[var(--cb-glass-3)]'
            }`}
          >
            <span
              aria-hidden="true"
              className="grid h-7 w-7 flex-none grid-cols-2 overflow-hidden rounded-[9px] shadow-[inset_0_0_0_1px_rgba(0,0,0,.08)]"
            >
              {option.swatches.map((hex) => (
                <i key={hex} style={{ background: hex }} />
              ))}
            </span>
            <span className="truncate">{labels[option.id]}</span>
            <AnimatePresence initial={false}>
              {selected ? (
                <m.span
                  aria-hidden="true"
                  className="ml-auto grid h-[18px] w-[18px] flex-none place-items-center rounded-full bg-[var(--cb-pill)] text-[var(--cb-on-pill)]"
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.7 }}
                  transition={{ duration: 0.22, ease: CORBEL_EASE }}
                >
                  <Check className="h-2.5 w-2.5" strokeWidth={3} />
                </m.span>
              ) : null}
            </AnimatePresence>
          </button>
        )
      })}
    </div>
  )
}
