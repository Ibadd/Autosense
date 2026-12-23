import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LazyMotion, MotionConfig, domMax } from 'motion/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { PalettePicker } from '@/components/corbel/PalettePicker'
import { ThemeProvider } from '@/features/preferences/ThemeProvider'
import { useTheme } from '@/features/preferences/useTheme'

function PaletteHarness() {
  const { palette, setPalette, theme, setTheme } = useTheme()
  return (
    <div>
      <PalettePicker
        value={palette}
        onChange={setPalette}
        labels={{ mono: 'Mono', ocean: 'Ocean', sage: 'Sage', pastel: 'Pastel' }}
      />
      <button type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        Toggle Mode
      </button>
    </div>
  )
}

describe('PalettePicker & ThemeProvider palette persistence', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-palette')
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.classList.remove('dark', 'cb')
  })

  it('defaults to mono palette and switches palettes with DOM + localStorage sync', async () => {
    const user = userEvent.setup()
    render(
      <MotionConfig reducedMotion="always">
        <LazyMotion features={domMax}>
          <ThemeProvider>
            <PaletteHarness />
          </ThemeProvider>
        </LazyMotion>
      </MotionConfig>,
    )

    expect(document.documentElement.getAttribute('data-palette')).toBe('mono')
    expect(screen.getByRole('radio', { name: 'Mono' })).toHaveAttribute('aria-checked', 'true')

    await user.click(screen.getByRole('radio', { name: 'Ocean' }))
    expect(document.documentElement.getAttribute('data-palette')).toBe('ocean')
    expect(window.localStorage.getItem('autosense:palette')).toBe('ocean')
    expect(screen.getByRole('radio', { name: 'Ocean' })).toHaveAttribute('aria-checked', 'true')

    await user.click(screen.getByRole('radio', { name: 'Sage' }))
    expect(document.documentElement.getAttribute('data-palette')).toBe('sage')
    expect(window.localStorage.getItem('autosense:palette')).toBe('sage')

    await user.click(screen.getByRole('button', { name: 'Toggle Mode' }))
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })
})
