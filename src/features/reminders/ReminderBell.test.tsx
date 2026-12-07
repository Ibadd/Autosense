import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { LanguageProvider } from '@/features/preferences/LanguageProvider'
import { ReminderBell } from '@/features/reminders/ReminderBell'

vi.mock('@/features/vehicles/useActiveVehicle', () => ({
  useActiveVehicle: () => ({
    activeVehicle: {
      id: 'v-1',
      ownerId: 'u-1',
      make: 'Toyota',
      model: 'Vios',
      modelYear: 2003,
      nickname: 'Noir',
      licensePlate: null,
      variant: '1.5G',
      engine: null,
      transmission: null,
      fuelType: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  }),
}))

vi.mock('@/features/settings/hooks', () => ({
  useUserProfile: () => ({ data: { remindersEnabled: true, browserNotificationsEnabled: false } }),
}))

vi.mock('@/features/maintenance/hooks', () => ({
  useMaintenanceSchedules: () => ({ data: [] }),
  useMaintenanceRecords: () => ({ data: [] }),
}))

vi.mock('@/features/odometer/hooks', () => ({
  useOdometerReadings: () => ({ data: [] }),
}))

function renderBell() {
  const qc = new QueryClient()
  return render(
    <QueryClientProvider client={qc}>
      <LanguageProvider>
        <MemoryRouter>
          <div>
            <button type="button">Outside target</button>
            <ReminderBell />
          </div>
        </MemoryRouter>
      </LanguageProvider>
    </QueryClientProvider>,
  )
}

describe('ReminderBell dropdown popover', () => {
  it('opens below the bell, toggles, and auto-closes on outside pointerdown or Escape', async () => {
    const user = userEvent.setup()
    renderBell()

    const bell = screen.getByRole('button', { name: /maintenance reminders/i })
    expect(bell).toHaveAttribute('aria-expanded', 'false')

    await user.click(bell)
    expect(bell).toHaveAttribute('aria-expanded', 'true')
    const panel = await screen.findByRole('dialog')
    expect(panel).toBeInTheDocument()

    // Clicking outside closes the dropdown
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside target' }))
    expect(bell).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    // Re-open and close with Escape
    await user.click(bell)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(bell).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })
})
