import { describe, expect, it } from 'vitest'
import { parseAiMaintenanceInsights } from '@/lib/ai/insightsSchema'

describe('parseAiMaintenanceInsights', () => {
  it('validates structured insights and separates facts from assumptions', () => {
    const parsed = parseAiMaintenanceInsights({
      summary: 'One schedule is overdue and two schedules lack baseline history.',
      factsObserved: ['Engine oil is 400 km overdue based on latest odometer.'],
      assumptionsAndGaps: ['Transmission fluid last service date is unknown.'],
      prioritySuggestions: [
        {
          title: 'Service Engine Oil',
          rationale: 'Configured interval has been exceeded.',
          urgency: 'high',
        },
      ],
      inspectionNotice: 'Verify physically with a technician.',
    })

    expect(parsed.factsObserved).toHaveLength(1)
    expect(parsed.assumptionsAndGaps).toHaveLength(1)
    expect(parsed.prioritySuggestions[0].urgency).toBe('high')
  })

  it('throws when summary is empty', () => {
    expect(() => parseAiMaintenanceInsights({ summary: '  ' })).toThrow()
  })
})
