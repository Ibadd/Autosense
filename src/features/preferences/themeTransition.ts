import { flushSync } from 'react-dom'

export interface CircularTransitionOptions {
  /** Element whose center is used as the circle origin (falls back to viewport center). */
  originElement?: HTMLElement | null
  /** Duration of the circular reveal in ms. Defaults to 650. */
  duration?: number
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { ready: Promise<void> }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Runs a theme change inside the View Transitions API with a circular clip-path reveal
 * expanding from `originElement`. Falls back to an instant update when the API is
 * unsupported or when `prefers-reduced-motion: reduce` is enabled.
 */
export function runCircularThemeTransition(
  apply: () => void,
  options: CircularTransitionOptions = {},
): void {
  const { originElement, duration = 650 } = options

  if (typeof document === 'undefined' || typeof window === 'undefined') {
    apply()
    return
  }

  const doc = document as ViewTransitionDocument
  if (typeof doc.startViewTransition !== 'function' || prefersReducedMotion()) {
    apply()
    return
  }

  let x = window.innerWidth / 2
  let y = window.innerHeight / 2

  if (originElement) {
    const rect = originElement.getBoundingClientRect()
    if (rect.width > 0 || rect.height > 0) {
      x = rect.left + rect.width / 2
      y = rect.top + rect.height / 2
    }
  }

  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  )

  try {
    const transition = doc.startViewTransition(() => {
      flushSync(apply)
    })

    if (transition?.ready && typeof transition.ready.then === 'function') {
      transition.ready
        .then(() => {
          if (typeof document.documentElement.animate !== 'function') return
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration,
              easing: 'cubic-bezier(.65,0,.35,1)',
              pseudoElement: '::view-transition-new(root)',
            },
          )
        })
        .catch(() => {
          // The reveal is decorative; the theme state is already applied.
        })
    }
  } catch {
    apply()
  }
}
