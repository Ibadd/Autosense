import { describe, expect, it } from 'vitest'
import {
  computeSummaryFromSamples,
  createSimulatorSample,
  decodeMode03Dtcs,
  decodePidValue,
  downsampleObdSamples,
} from '@/lib/obd/elm327'

describe('ELM327 protocol decoder and simulator', () => {
  it('decodes standard Mode 01 PIDs accurately', () => {
    // RPM: (0x1A * 256 + 0xF8) / 4 = 1726 rpm
    expect(decodePidValue('010C', 'SEARCHING...\r\n41 0C 1A F8\r\n>')).toBe(1726)
    // Coolant: 0x82 (130) - 40 = 90 C
    expect(decodePidValue('0105', '410582>')).toBe(90)
    // Speed: 0x3C = 60 km/h
    expect(decodePidValue('010D', '41 0D 3C >')).toBe(60)
    // Intake Air Temp: 0x4B (75) - 40 = 35 C
    expect(decodePidValue('010F', '41 0F 4B')).toBe(35)
    // MAF: (0x04 * 256 + 0xB0) / 100 = 12.00 g/s
    expect(decodePidValue('0110', '41 10 04 B0')).toBe(12)
    // STFT: ((128 - 128) * 100) / 128 = 0%
    expect(decodePidValue('0106', '41 06 80')).toBe(0)
    // NO DATA returns null
    expect(decodePidValue('010C', 'NO DATA\r\n>')).toBeNull()
  })

  it('decodes Mode 03 DTC frames including CAN count byte and skips 0000 padding', () => {
    // 01 71 -> P0171, 03 00 -> P0300, 00 00 -> skipped
    expect(decodeMode03Dtcs('43 01 71 03 00 00 00 >')).toEqual(['P0171', 'P0300'])
    // CAN ISO-TP with 1-byte count prefix (02): 43 02 01 71 41 20 -> P0171, C0120
    expect(decodeMode03Dtcs('43 02 01 71 41 20')).toEqual(['C0120', 'P0171'])
    expect(decodeMode03Dtcs('NO DATA')).toEqual([])
  })

  it('computes summary metrics and downsamples large live captures', () => {
    const samples = Array.from({ length: 450 }, (_, idx) =>
      createSimulatorSample(idx + 1, 'warm_coolant_dtc_demo').sample,
    )
    const summary = computeSummaryFromSamples(samples)
    expect(summary.rpm?.count).toBe(450)
    expect(summary.coolantTempC?.max).toBeGreaterThan(100)

    const compact = downsampleObdSamples(samples, 300)
    expect(compact).toHaveLength(300)
  })
})
