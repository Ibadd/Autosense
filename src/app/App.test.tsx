import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '@/app/router'

afterEach(() => {
  cleanup()
})

describe('AppRoutes', () => {
  it('redirects root path to Dashboard', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })

  it('navigates between primary sections from the sidebar', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('link', { name: 'My Garage' }))
    expect(screen.getByRole('heading', { level: 1, name: 'My Garage' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Maintenance' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Maintenance' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Expenses' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Expenses' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Settings' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
  })

  it('renders a 404 screen for unknown routes', () => {
    render(
      <MemoryRouter initialEntries={['/does-not-exist']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
  })
})
