import { describe, expect, it } from 'vitest'
import { parseAiDiagnosticResult } from '@/lib/ai/diagnosticsSchema'
import {
  evaluateDeterministicSafety,
  mergeSafetyTriage,
  parseManualDtcCodes,
} from '@/lib/diagnostics/safety'
import type { ObdImportSession } from '@/types/domain'

describe('Phase 6 diagnostic safety controls', () => {
  it('flags critical braking symptoms in English and Indonesian as stop_driving_now', () => {
    const enCheck = evaluateDeterministicSafety({
      symptoms: 'Brake pedal went to the floor and brakes failed on downhill',
      symptomTags: [],
      dtcCodes: [],
    })
    expect(enCheck.minimumTriage).toBe('stop_driving_now')
    expect(enCheck.flags.some((f) => f.code === 'text_brake_failure')).toBe(true)

    const idCheck = evaluateDeterministicSafety({
      symptoms: 'Rem blong saat turunan dan lampu oli merah menyala',
      symptomTags: [],
      dtcCodes: [],
    })
    expect(idCheck.minimumTriage).toBe('stop_driving_now')
    expect(idCheck.flags.some((f) => f.code === 'text_brake_failure')).toBe(true)
    expect(idCheck.flags.some((f) => f.code === 'text_oil_pressure')).toBe(true)
  })

  it('escalates coolant >= 105 C in linked OBD session to stop_driving_now', () => {
    const session = {
      id: 'obd-1',
      ownerId: 'u-1',
      vehicleId: 'v-1',
      fileName: 'log.csv',
      sourceApp: 'Torque',
      recordedAt: '2026-12-06',
      rowCount: 10,
      dtcCodes: ['P0300'],
      summaryMetrics: {
        coolantTempC: { min: 88, avg: 99, max: 106.5, count: 10 },
      },
      samples: [],
      notes: null,
      createdAt: '2026-12-06T00:00:00Z',
    } satisfies ObdImportSession

    const result = evaluateDeterministicSafety({
      symptoms: 'Engine feels slightly warm in traffic',
      symptomTags: [],
      dtcCodes: [],
      obdSession: session,
    })

    expect(result.minimumTriage).toBe('stop_driving_now')
    expect(result.flags.some((f) => f.code === 'obd_coolant_critical')).toBe(true)
    expect(result.flags.some((f) => f.code === 'dtc_misfire')).toBe(true)
  })

  it('never allows AI output to downgrade deterministic stop_driving_now or claim certainty', () => {
    expect(mergeSafetyTriage('stop_driving_now', 'monitor_and_plan')).toBe('stop_driving_now')
    expect(mergeSafetyTriage('monitor_and_plan', 'inspect_soon')).toBe('inspect_soon')

    const parsed = parseAiDiagnosticResult(
      {
        safetyTriage: 'monitor_and_plan',
        summary: 'Preliminary triage summary.',
        observedEvidence: ['Coolant peaked at 106.5 C', 'Coolant peaked at 106.5 C'],
        possibleCauses: [
          {
            title: 'Stuck thermostat',
            likelihood: 'certain',
            rationale: 'Could restrict coolant flow.',
            supportingEvidence: ['High coolant temp'],
            uncertaintyNote: '',
          },
          {
            title: 'Cooling fan relay',
            likelihood: 'moderate',
            rationale: 'Fan may not engage in traffic.',
            supportingEvidence: [],
            uncertaintyNote: 'Requires electrical relay test.',
          },
        ],
        missingInformation: ['Pressure test result'],
        recommendedPhysicalChecks: [
          {
            step: 'Check reservoir level only when engine is completely cold',
            performer: 'owner_visual_only',
            why: 'Confirms coolant presence safely.',
          },
          {
            step: 'Perform cooling system pressure test',
            performer: 'qualified_mechanic',
            why: 'Identifies leaks under pressure.',
          },
        ],
        disclaimer: '',
      },
      'stop_driving_now',
    )

    expect(parsed.safetyTriage).toBe('stop_driving_now')
    expect(parsed.observedEvidence).toHaveLength(1)
    expect(parsed.possibleCauses[0].likelihood).toBe('low')
    expect(parsed.possibleCauses[1].likelihood).toBe('moderate')
    expect(parsed.possibleCauses[0].uncertaintyNote.length).toBeGreaterThan(10)
    expect(parsed.disclaimer.toLowerCase()).toContain('mechanic')
  })

  it('extracts and deduplicates valid OBD-II DTC codes from manual text', () => {
    expect(parseManualDtcCodes('Found p0171, P0300, invalid Z9999, and P0171')).toEqual([
      'P0171',
      'P0300',
    ])
  })
})
