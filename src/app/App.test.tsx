import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '@/app/router'
import { ErrorBoundary } from '@/components/layout/ErrorBoundary'
import * as AuthModule from '@/features/auth/useAuth'
import { LanguageProvider } from '@/features/preferences/LanguageProvider'
import { ThemeProvider } from '@/features/preferences/ThemeProvider'

function renderWithProviders(initialEntries: string[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <ThemeProvider>
      <LanguageProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={initialEntries}>
            <AppRoutes />
          </MemoryRouter>
        </QueryClientProvider>
      </LanguageProvider>
    </ThemeProvider>,
  )
}

function ThrowingChild(): never {
  throw new Error('Test render failure')
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.localStorage.clear()
  document.documentElement.classList.remove('dark')
  document.documentElement.lang = 'en'
})

describe('AppRoutes', () => {
  it('redirects unauthenticated users to the sign-in screen', async () => {
    vi.spyOn(AuthModule, 'useAuth').mockReturnValue({
      user: null,
      session: null,
      isLoading: false,
      isConfigured: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      resetPassword: vi.fn(),
    })

    renderWithProviders(['/dashboard'])

    expect(
      await screen.findByRole('heading', { name: 'Sign in to AutoSense' }),
    ).toBeInTheDocument()
  })

  it('renders public registration route', async () => {
    vi.spyOn(AuthModule, 'useAuth').mockReturnValue({
      user: null,
      session: null,
      isLoading: false,
      isConfigured: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      resetPassword: vi.fn(),
    })

    renderWithProviders(['/register'])
    expect(
      await screen.findByRole('heading', { name: 'Create your AutoSense account' }),
    ).toBeInTheDocument()
  })

  it('allows authenticated users to navigate primary sections', async () => {
    const user = userEvent.setup()

    vi.spyOn(AuthModule, 'useAuth').mockReturnValue({
      user: { id: 'user-1', email: 'driver@example.com' } as AuthModule.AuthContextValue['user'],
      session: null,
      isLoading: false,
      isConfigured: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      resetPassword: vi.fn(),
    })

    renderWithProviders(['/'])

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Dashboard' }, { timeout: 5000 }),
    ).toBeInTheDocument()

    const primaryNav = within(screen.getByRole('navigation', { name: 'Primary' }))

    await user.click(primaryNav.getByRole('link', { name: 'My Garage' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'My Garage' }, { timeout: 5000 }),
    ).toBeInTheDocument()

    await user.click(primaryNav.getByRole('link', { name: 'Maintenance' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Maintenance' }, { timeout: 5000 }),
    ).toBeInTheDocument()

    await user.click(primaryNav.getByRole('link', { name: 'Expenses' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Expenses' }, { timeout: 5000 }),
    ).toBeInTheDocument()

    await user.click(primaryNav.getByRole('link', { name: 'Insights & OBD' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Insights & OBD' }, { timeout: 5000 }),
    ).toBeInTheDocument()

    await user.click(primaryNav.getByRole('link', { name: 'Settings' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Settings' }, { timeout: 5000 }),
    ).toBeInTheDocument()
  }, 15_000)

  it('switches theme to dark mode and language to Bahasa Indonesia', async () => {
    const user = userEvent.setup()

    vi.spyOn(AuthModule, 'useAuth').mockReturnValue({
      user: { id: 'user-1', email: 'driver@example.com' } as AuthModule.AuthContextValue['user'],
      session: null,
      isLoading: false,
      isConfigured: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      resetPassword: vi.fn(),
    })

    renderWithProviders(['/dashboard'])
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })

    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(window.localStorage.getItem('autosense:theme')).toBe('dark')

    await user.click(screen.getByRole('button', { name: 'Switch language' }))
    expect(document.documentElement.lang).toBe('id')
    expect(window.localStorage.getItem('autosense:language')).toBe('id')
    expect(screen.getByRole('heading', { level: 1, name: 'Dasbor' })).toBeInTheDocument()
    const primaryNav = within(screen.getByRole('navigation', { name: 'Primary' }))
    expect(primaryNav.getByRole('link', { name: 'Garasi Saya' })).toBeInTheDocument()
    expect(primaryNav.getByRole('link', { name: 'Perawatan' })).toBeInTheDocument()
    expect(primaryNav.getByRole('link', { name: 'Pengeluaran' })).toBeInTheDocument()
    expect(primaryNav.getByRole('link', { name: 'Analitik & OBD' })).toBeInTheDocument()
    expect(primaryNav.getByRole('link', { name: 'Pengaturan' })).toBeInTheDocument()

    const mobileNav = within(screen.getByRole('navigation', { name: 'Mobile navigation' }))
    expect(mobileNav.getByRole('link', { name: 'Garasi Saya' })).toBeInTheDocument()
    expect(mobileNav.getByRole('link', { name: 'Pengaturan' })).toBeInTheDocument()
  })

  it('renders a 404 screen for unknown authenticated routes', async () => {
    vi.spyOn(AuthModule, 'useAuth').mockReturnValue({
      user: { id: 'user-1', email: 'driver@example.com' } as AuthModule.AuthContextValue['user'],
      session: null,
      isLoading: false,
      isConfigured: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      resetPassword: vi.fn(),
    })

    renderWithProviders(['/does-not-exist'])
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument()
  })

  it('catches unexpected render errors in ErrorBoundary', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    render(
      <LanguageProvider>
        <ErrorBoundary>
          <ThrowingChild />
        </ErrorBoundary>
      </LanguageProvider>,
    )

    expect(screen.getByText('Something went wrong')).toBeInTheDocument()
    expect(screen.getByText('Test render failure')).toBeInTheDocument()
    expect(consoleErrorSpy).toHaveBeenCalled()
  })
})
