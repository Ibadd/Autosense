import { describe, expect, it } from 'vitest'
import {
  downsampleObdSamples,
  extractDtcCodes,
  generateSampleObdCsv,
  parseObdCsv,
} from '@/lib/obd/parser'

describe('parseObdCsv', () => {
  it('parses Torque-style CSV with all 7 sensors and computes summary stats', () => {
    const result = parseObdCsv(generateSampleObdCsv())

    expect(result.sourceApp).toBe('Torque')
    expect(result.detectedDate).toBe('2026-12-01')
    expect(result.rowCount).toBe(9)
    expect(result.detectedSensors).toEqual([
      'rpm',
      'coolantTempC',
      'speedKmh',
      'intakeTempC',
      'mafGs',
      'stftPercent',
      'ltftPercent',
    ])
    expect(result.summaryMetrics.rpm?.min).toBe(780)
    expect(result.summaryMetrics.rpm?.max).toBe(2950)
    expect(result.summaryMetrics.coolantTempC?.max).toBe(92)
    expect(result.dtcCodes).toEqual([])
  })

  it('handles semicolon delimiters, unit conversion (F->C, mph->km/h), and DTC extraction', () => {
    const csv = [
      'Time;RPM;Coolant Temp (°F);Vehicle Speed (mph);Error Codes',
      '00:00:01;800;194;0;P0171 P0300',
      '00:00:02;2000;212;60;P0171',
    ].join('\n')

    const result = parseObdCsv(csv)
    expect(result.rowCount).toBe(2)
    expect(result.samples[0].coolantTempC).toBe(90)
    expect(result.samples[1].coolantTempC).toBe(100)
    expect(result.samples[1].speedKmh).toBeCloseTo(96.56, 1)
    expect(result.dtcCodes).toEqual(['P0171', 'P0300'])
    expect(result.summaryMetrics.mafGs).toBeUndefined()
  })

  it('downsamples large datasets while preserving endpoints', () => {
    const header = 'Time,RPM'
    const rows = Array.from({ length: 500 }, (_, i) => `00:00:${i},${800 + i}`)
    const parsed = parseObdCsv([header, ...rows].join('\n'), 50)

    expect(parsed.rowCount).toBe(500)
    expect(parsed.samples).toHaveLength(50)
    expect(parsed.samples[0].rpm).toBe(800)
    expect(parsed.samples[49].rpm).toBe(1299)
  })

  it('rejects empty CSV or CSVs without supported OBD columns', () => {
    expect(() => parseObdCsv('only-header')).toThrow()
    expect(() => parseObdCsv('Name,Color\nCar,Red')).toThrow(/No supported OBD-II sensor/i)
  })

  it('extracts valid standard OBD-II DTC codes cleanly', () => {
    expect(extractDtcCodes('Faults: p0420, U0100; ignore X9999 and P0420')).toEqual([
      'P0420',
      'U0100',
    ])
  })

  it('returns samples unchanged when already under maxPoints', () => {
    const parsed = parseObdCsv(generateSampleObdCsv())
    expect(downsampleObdSamples(parsed.samples, 300)).toHaveLength(9)
  })
})
