import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LazyMotion, MotionConfig, domMax } from 'motion/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeRevealToggle } from '@/components/corbel/ThemeRevealToggle'
import { ThemeProvider } from '@/features/preferences/ThemeProvider'
import { useTheme } from '@/features/preferences/useTheme'

function setStartViewTransition(impl?: (cb: () => void) => { ready: Promise<void> }) {
  if (impl) {
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: impl,
    })
  } else {
    Reflect.deleteProperty(document, 'startViewTransition')
  }
}

function ThemeToggleHarness() {
  const { theme, resolvedTheme, setTheme } = useTheme()
  return (
    <div>
      <span data-testid="theme-mode">{theme}</span>
      <span data-testid="resolved-theme">{resolvedTheme}</span>
      <ThemeRevealToggle theme={resolvedTheme} onThemeChange={setTheme} />
    </div>
  )
}

function renderHarness() {
  return render(
    <MotionConfig reducedMotion="always">
      <LazyMotion features={domMax}>
        <ThemeProvider>
          <ThemeToggleHarness />
        </ThemeProvider>
      </LazyMotion>
    </MotionConfig>,
  )
}

describe('ThemeRevealToggle & ThemeProvider integration', () => {
  const originalMatchMedia = window.matchMedia
  const originalAnimate = document.documentElement.animate

  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.classList.remove('dark', 'light', 'cb')
    document.documentElement.style.colorScheme = ''
    setStartViewTransition(undefined)
  })

  afterEach(() => {
    cleanup()
    window.matchMedia = originalMatchMedia
    document.documentElement.animate = originalAnimate
    setStartViewTransition(undefined)
    vi.restoreAllMocks()
  })

  it('falls back to an instant switch without startViewTransition and syncs DOM + localStorage from system mode', async () => {
    const user = userEvent.setup()
    renderHarness()

    expect(screen.getByTestId('theme-mode')).toHaveTextContent('system')
    expect(screen.getByTestId('resolved-theme')).toHaveTextContent('light')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.style.colorScheme).toBe('light')

    const toDarkBtn = screen.getByRole('button', { name: 'Switch to dark theme' })
    await user.click(toDarkBtn)

    expect(screen.getByTestId('theme-mode')).toHaveTextContent('dark')
    expect(screen.getByTestId('resolved-theme')).toHaveTextContent('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(window.localStorage.getItem('autosense:theme')).toBe('dark')

    const toLightBtn = screen.getByRole('button', { name: 'Switch to light theme' })
    await user.click(toLightBtn)

    expect(screen.getByTestId('theme-mode')).toHaveTextContent('light')
    expect(screen.getByTestId('resolved-theme')).toHaveTextContent('light')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(window.localStorage.getItem('autosense:theme')).toBe('light')
  })

  it('skips startViewTransition when prefers-reduced-motion is reduce', async () => {
    const user = userEvent.setup()
    const startViewTransition = vi.fn((cb: () => void) => {
      cb()
      return { ready: Promise.resolve() }
    })
    setStartViewTransition(startViewTransition)

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))

    renderHarness()
    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))

    expect(startViewTransition).not.toHaveBeenCalled()
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('uses startViewTransition and animates ::view-transition-new(root) clipPath when supported', async () => {
    const user = userEvent.setup()
    let themeDuringCallback: string | null = null

    const startViewTransition = vi.fn((cb: () => void) => {
      cb()
      themeDuringCallback = document.documentElement.getAttribute('data-theme')
      return { ready: Promise.resolve() }
    })
    setStartViewTransition(startViewTransition)

    const animateSpy = vi.fn()
    document.documentElement.animate = animateSpy

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))

    renderHarness()
    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))

    expect(startViewTransition).toHaveBeenCalledTimes(1)
    expect(themeDuringCallback).toBe('dark')

    await waitFor(() => {
      expect(animateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          clipPath: [
            expect.stringMatching(/^circle\(0px at /),
            expect.stringMatching(/^circle\(.+px at /),
          ],
        }),
        expect.objectContaining({
          duration: 650,
          easing: 'cubic-bezier(.65,0,.35,1)',
          pseudoElement: '::view-transition-new(root)',
        }),
      )
    })
  })
})
