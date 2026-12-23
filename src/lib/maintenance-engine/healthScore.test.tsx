import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { LazyMotion, MotionConfig, domMax } from 'motion/react'
import { describe, expect, it } from 'vitest'
import { VehicleHealthGauge } from '@/components/corbel/VehicleHealthGauge'
import { LanguageProvider } from '@/features/preferences/LanguageProvider'
import { calculateVehicleHealthScore } from '@/lib/maintenance-engine/healthScore'

describe('calculateVehicleHealthScore', () => {
  it('returns empty tier with score 0 when there are no active schedules', () => {
    const res = calculateVehicleHealthScore({
      upToDate: 0,
      dueSoon: 0,
      due: 0,
      overdue: 0,
      unknown: 0,
      inactive: 2,
    })
    expect(res.score).toBe(0)
    expect(res.hasSchedules).toBe(false)
    expect(res.tier).toBe('empty')
  })

  it('returns 100 and excellent tier when all active schedules are up to date', () => {
    const res = calculateVehicleHealthScore({
      upToDate: 5,
      dueSoon: 0,
      due: 0,
      overdue: 0,
      unknown: 0,
      inactive: 0,
    })
    expect(res.score).toBe(100)
    expect(res.hasSchedules).toBe(true)
    expect(res.tier).toBe('excellent')
  })

  it('calculates deterministic weighted score across mixed schedule statuses', () => {
    // (2*100 + 1*75 + 1*35 + 1*0) / 5 = 310 / 5 = 62
    const res = calculateVehicleHealthScore({
      upToDate: 2,
      dueSoon: 1,
      due: 1,
      overdue: 1,
      unknown: 0,
      inactive: 0,
    })
    expect(res.score).toBe(62)
    expect(res.tier).toBe('attention')
    expect(res.attentionCount).toBe(3)
    expect(res.healthyCount).toBe(2)
  })

  it('returns critical tier when overdue items pull score low', () => {
    const res = calculateVehicleHealthScore({
      upToDate: 0,
      dueSoon: 0,
      due: 1,
      overdue: 3,
      unknown: 0,
      inactive: 0,
    })
    expect(res.score).toBe(9)
    expect(res.tier).toBe('critical')
  })
})

describe('VehicleHealthGauge', () => {
  it('renders accessible gauge readout and maintenance link', () => {
    render(
      <MotionConfig reducedMotion="always">
        <LazyMotion features={domMax}>
          <LanguageProvider>
            <MemoryRouter>
              <VehicleHealthGauge
                counts={{
                  upToDate: 4,
                  dueSoon: 1,
                  due: 0,
                  overdue: 0,
                  unknown: 0,
                  inactive: 0,
                }}
              />
            </MemoryRouter>
          </LanguageProvider>
        </LazyMotion>
      </MotionConfig>,
    )

    expect(screen.getByRole('img', { name: /95/i })).toBeInTheDocument()
    expect(screen.getByText('4/5')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /review maintenance/i })).toHaveAttribute(
      'href',
      '/maintenance',
    )
  })
})
