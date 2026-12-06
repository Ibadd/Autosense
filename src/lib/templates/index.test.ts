import { describe, expect, it } from 'vitest'
import {
  BLANK_STARTER_TEMPLATE_ITEMS,
  parseTemplateJson,
  serializeTemplateJson,
} from '@/lib/templates'
import type { MaintenanceTemplate } from '@/types/domain'

describe('User-verified maintenance templates', () => {
  it('never pre-fills invented manufacturer intervals in the blank starter checklist', () => {
    expect(BLANK_STARTER_TEMPLATE_ITEMS.length).toBeGreaterThan(5)
    for (const item of BLANK_STARTER_TEMPLATE_ITEMS) {
      expect(item.intervalKm).toBeNull()
      expect(item.intervalMonths).toBeNull()
    }
  })

  it('round-trips a template through portable JSON export/import', () => {
    const tpl: MaintenanceTemplate = {
      id: 'tpl-1',
      ownerId: 'u-1',
      name: 'Personal Manual Schedule',
      vehicleMake: 'Honda',
      vehicleModel: 'Jazz',
      yearRange: '2017-2020',
      engineNotes: '1.5L L15Z',
      sourceReference: '2018 Honda Jazz Owner Manual p. 410',
      items: [
        {
          itemName: 'Engine Oil',
          category: 'Fluids & Filters',
          intervalKm: 10000,
          intervalMonths: 6,
          dueSoonThresholdKm: 500,
          dueSoonThresholdDays: 14,
          scheduleSourceNote: 'Manual p. 410',
        },
      ],
      createdAt: '2026-12-06T00:00:00Z',
      updatedAt: '2026-12-06T00:00:00Z',
    }

    const serialized = serializeTemplateJson(tpl)
    const parsed = parseTemplateJson(serialized)
    expect(parsed.name).toBe(tpl.name)
    expect(parsed.sourceReference).toBe(tpl.sourceReference)
    expect(parsed.items).toHaveLength(1)
    expect(parsed.items[0].intervalKm).toBe(10000)
  })

  it('rejects template JSON without sourceReference or with malformed syntax', () => {
    expect(() => parseTemplateJson('{not json')).toThrow()
    expect(() =>
      parseTemplateJson(
        JSON.stringify({
          format: 'autosense-maintenance-template-v1',
          name: 'Bad Template',
          sourceReference: '',
          items: [{ itemName: 'Engine Oil' }],
        }),
      ),
    ).toThrow()
  })
})
