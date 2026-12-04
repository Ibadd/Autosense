import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '@/app/router'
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

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.localStorage.clear()
  document.documentElement.classList.remove('dark')
  document.documentElement.lang = 'en'
})

describe('AppRoutes', () => {
  it('redirects unauthenticated users to the sign-in screen', () => {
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

    expect(screen.getByRole('heading', { name: 'Sign in to AutoSense' })).toBeInTheDocument()
  })

  it('renders public registration route', () => {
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
    expect(screen.getByRole('heading', { name: 'Create your AutoSense account' })).toBeInTheDocument()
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

    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'My Garage' }))
    expect(screen.getByRole('heading', { level: 1, name: 'My Garage' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Maintenance' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Maintenance' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Expenses' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Expenses' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Settings' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
  })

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

    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(window.localStorage.getItem('autosense:theme')).toBe('dark')

    await user.click(screen.getByRole('button', { name: 'Switch language' }))
    expect(document.documentElement.lang).toBe('id')
    expect(window.localStorage.getItem('autosense:language')).toBe('id')
    expect(screen.getByRole('heading', { level: 1, name: 'Dasbor' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Garasi Saya' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Perawatan' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pengeluaran' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pengaturan' })).toBeInTheDocument()
  })

  it('renders a 404 screen for unknown authenticated routes', () => {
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
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
  })
})
