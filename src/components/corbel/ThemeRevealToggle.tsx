import { AnimatePresence, m } from 'motion/react'
import { Moon, Sun } from 'lucide-react'
import { runCircularThemeTransition } from '@/features/preferences/themeTransition'
import type { ResolvedTheme } from '@/features/preferences/useTheme'
import { cn } from '@/lib/utils'

export interface ThemeRevealToggleProps {
  /** Current resolved theme ('light' | 'dark'). */
  theme: ResolvedTheme
  /** Called with the new theme inside the view transition so the DOM updates before the snapshot. */
  onThemeChange: (theme: ResolvedTheme) => void
  /** Length of the circular reveal in milliseconds. */
  duration?: number
  /** Accessible label for switching to light theme. */
  switchToLightLabel?: string
  /** Accessible label for switching to dark theme. */
  switchToDarkLabel?: string
  className?: string
  iconClassName?: string
}

/**
 * A theme switch that reveals the new theme with a circle growing out of the button.
 * Uses the View Transitions API and falls back to an instant switch where it is missing
 * or when the visitor prefers reduced motion.
 */
export function ThemeRevealToggle({
  theme,
  onThemeChange,
  duration = 650,
  switchToLightLabel = 'Switch to light theme',
  switchToDarkLabel = 'Switch to dark theme',
  className,
  iconClassName,
}: ThemeRevealToggleProps) {
  const isDark = theme === 'dark'
  const label = isDark ? switchToLightLabel : switchToDarkLabel

  const handleToggle = (btn: HTMLButtonElement) => {
    const next: ResolvedTheme = isDark ? 'light' : 'dark'
    runCircularThemeTransition(() => onThemeChange(next), {
      originElement: btn,
      duration,
    })
  }

  return (
    <m.button
      type="button"
      onClick={(event) => handleToggle(event.currentTarget)}
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.92 }}
      aria-label={label}
      title={label}
      className={cn(
        'relative grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full border border-input bg-card text-foreground shadow-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <m.span
          key={isDark ? 'sun' : 'moon'}
          initial={{ y: 18, rotate: -90, opacity: 0 }}
          animate={{ y: 0, rotate: 0, opacity: 1 }}
          exit={{ y: -18, rotate: 90, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 26 }}
          className="grid place-items-center"
        >
          {isDark ? (
            <Sun className={cn('h-4 w-4', iconClassName)} aria-hidden="true" />
          ) : (
            <Moon className={cn('h-4 w-4', iconClassName)} aria-hidden="true" />
          )}
        </m.span>
      </AnimatePresence>
    </m.button>
  )
}

export default ThemeRevealToggle
