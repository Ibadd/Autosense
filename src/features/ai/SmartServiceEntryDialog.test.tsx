import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as AiApi from '@/features/ai/api'
import { SmartServiceEntryDialog } from '@/features/ai/SmartServiceEntryDialog'
import { LanguageProvider } from '@/features/preferences/LanguageProvider'
import type { MaintenanceSchedule } from '@/types/domain'

const sampleSchedules: MaintenanceSchedule[] = [
  {
    id: 'sched-oil',
    ownerId: 'user-1',
    vehicleId: 'veh-1',
    itemName: 'Engine oil',
    category: 'Fluids',
    intervalKm: 5000,
    intervalMonths: 6,
    dueSoonThresholdKm: 500,
    dueSoonThresholdDays: 14,
    baselineLastServiceDate: null,
    baselineLastServiceOdometerKm: null,
    scheduleSourceNote: null,
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
]

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.localStorage.clear()
})

describe('SmartServiceEntryDialog', () => {
  it('requires explicit user review and completion of missing date before saving', async () => {
    const user = userEvent.setup()
    const onConfirmSave = vi.fn().mockResolvedValue(undefined)
    const onClose = vi.fn()

    vi.spyOn(AiApi, 'extractSmartServiceEntry').mockResolvedValue({
      extraction: {
        title: 'Engine Oil & Filter Replacement',
        category: 'Fluids',
        description: 'Shell Helix HX6 10W-40 and oil filter',
        workshopName: null,
        serviceDate: null,
        odometerKm: null,
        costAmount: 450000,
        currencyCode: 'IDR',
        notes: null,
        suggestedScheduleId: 'sched-oil',
        missingFields: ['serviceDate', 'odometerKm'],
        warnings: ['Total cost combines oil and oil filter.'],
      },
      meta: { provider: 'gemini', model: 'gemini-2.5-flash' },
    })

    render(
      <LanguageProvider>
        <SmartServiceEntryDialog
          open={true}
          onClose={onClose}
          schedules={sampleSchedules}
          existingReadings={[]}
          defaultCurrency="IDR"
          onConfirmSave={onConfirmSave}
        />
      </LanguageProvider>,
    )

    const promptInput = screen.getByLabelText('Describe the service performed')
    await user.type(
      promptInput,
      'I replaced the engine oil with Shell Helix HX6 10W-40 and replaced the oil filter. Total cost was Rp450,000.',
    )
    await user.click(screen.getByRole('button', { name: 'Extract Details' }))

    // Review banner and missing fields warning appear; date is left empty (not invented)
    expect(await screen.findByText('Review before saving')).toBeInTheDocument()
    expect(screen.getByText(/Service date, Odometer \(km\)/i)).toBeInTheDocument()
    const dateInput = screen.getByLabelText('Service Date *') as HTMLInputElement
    expect(dateInput.value).toBe('')

    // Clicking Confirm without filling missing date blocks save
    await user.click(screen.getByRole('button', { name: 'Confirm & Save Record' }))
    expect(await screen.findByText(/Service date is required/i)).toBeInTheDocument()
    expect(onConfirmSave).not.toHaveBeenCalled()

    // User enters actual date and confirms
    await user.type(dateInput, '2026-12-01')
    await user.click(screen.getByRole('button', { name: 'Confirm & Save Record' }))

    expect(onConfirmSave).toHaveBeenCalledTimes(1)
    expect(onConfirmSave).toHaveBeenCalledWith(
      expect.objectContaining({
        values: expect.objectContaining({
          title: 'Engine Oil & Filter Replacement',
          serviceDate: '2026-12-01',
          costAmount: 450000,
          currencyCode: 'IDR',
          maintenanceScheduleId: 'sched-oil',
        }),
      }),
    )
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
