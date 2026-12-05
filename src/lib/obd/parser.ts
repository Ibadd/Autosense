import type {
  ObdMetricStats,
  ObdSamplePoint,
  ObdSensorKey,
  ObdSummaryMetrics,
} from '@/types/domain'

export const OBD_SENSOR_KEYS: ReadonlyArray<ObdSensorKey> = [
  'rpm',
  'coolantTempC',
  'speedKmh',
  'intakeTempC',
  'mafGs',
  'stftPercent',
  'ltftPercent',
]

export const MAX_OBD_CSV_BYTES = 10 * 1024 * 1024 // 10 MB
export const DEFAULT_MAX_OBD_SAMPLES = 300

interface ColumnMapping {
  timestampIndex: number | null
  dtcIndices: number[]
  sensors: Partial<
    Record<
      ObdSensorKey,
      {
        index: number
        convertFToC?: boolean
        convertMphToKmh?: boolean
      }
    >
  >
}

export interface ParsedObdCsv {
  sourceApp: string
  detectedDate: string | null
  rowCount: number
  detectedSensors: ObdSensorKey[]
  dtcCodes: string[]
  summaryMetrics: ObdSummaryMetrics
  samples: ObdSamplePoint[]
}

function detectDelimiter(headerLine: string): string {
  const commaCount = (headerLine.match(/,/g) ?? []).length
  const semiCount = (headerLine.match(/;/g) ?? []).length
  return semiCount > commaCount ? ';' : ','
}

function parseCsvRows(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '').trim()
  if (!cleaned) return []

  const firstNewline = cleaned.search(/\r?\n/)
  const firstLine = firstNewline >= 0 ? cleaned.slice(0, firstNewline) : cleaned
  const delimiter = detectDelimiter(firstLine)

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i]
    const next = cleaned[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(field.trim())
      field = ''
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim())
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row)
      }
      row = []
      field = ''
      i += 1
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim())
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row)
      }
      row = []
      field = ''
    } else {
      field += ch
    }
  }

  row.push(field.trim())
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row)
  }

  return rows
}

function isFahrenheitHeader(normalized: string): boolean {
  return /\(°?f\)|deg\s*f|\bfahrenheit\b/.test(normalized)
}

function isMphHeader(normalized: string): boolean {
  return /\bmph\b|\(mi\/h\)/.test(normalized)
}

function detectColumns(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {
    timestampIndex: null,
    dtcIndices: [],
    sensors: {},
  }

  headers.forEach((rawHeader, index) => {
    const h = rawHeader.trim().toLowerCase()
    if (!h) return

    if (
      mapping.timestampIndex === null &&
      (h.includes('device time') ||
        h.includes('gps time') ||
        h === 'time' ||
        h.includes('timestamp') ||
        h.includes('seconds') ||
        h.includes('elapsed'))
    ) {
      mapping.timestampIndex = index
      return
    }

    if (
      h.includes('dtc') ||
      h.includes('trouble code') ||
      h.includes('fault code') ||
      h.includes('error code')
    ) {
      mapping.dtcIndices.push(index)
      return
    }

    if (!mapping.sensors.rpm && (h.includes('engine rpm') || /\brpm\b/.test(h))) {
      mapping.sensors.rpm = { index }
      return
    }

    if (
      !mapping.sensors.coolantTempC &&
      (h.includes('coolant') || /\bect\b/.test(h))
    ) {
      mapping.sensors.coolantTempC = {
        index,
        convertFToC: isFahrenheitHeader(h),
      }
      return
    }

    if (
      !mapping.sensors.speedKmh &&
      (h.includes('vehicle speed') ||
        h.includes('speed (obd)') ||
        h === 'speed' ||
        h.startsWith('speed ('))
    ) {
      mapping.sensors.speedKmh = {
        index,
        convertMphToKmh: isMphHeader(h),
      }
      return
    }

    if (
      !mapping.sensors.intakeTempC &&
      (h.includes('intake air') || h.includes('intake temp') || /\biat\b/.test(h))
    ) {
      mapping.sensors.intakeTempC = {
        index,
        convertFToC: isFahrenheitHeader(h),
      }
      return
    }

    if (
      !mapping.sensors.mafGs &&
      (h.includes('mass air') || h.includes('air flow rate') || /\bmaf\b/.test(h))
    ) {
      mapping.sensors.mafGs = { index }
      return
    }

    if (
      !mapping.sensors.stftPercent &&
      (h.includes('short term fuel') ||
        h.includes('fuel trim bank 1 short') ||
        /\bstft\b/.test(h))
    ) {
      mapping.sensors.stftPercent = { index }
      return
    }

    if (
      !mapping.sensors.ltftPercent &&
      (h.includes('long term fuel') ||
        h.includes('fuel trim bank 1 long') ||
        /\bltft\b/.test(h))
    ) {
      mapping.sensors.ltftPercent = { index }
    }
  })

  return mapping
}

function detectSourceApp(headers: string[]): string {
  const joined = headers.join(' | ').toLowerCase()
  if (joined.includes('device time') && joined.includes('speed (obd)')) {
    return 'Torque'
  }
  if (joined.includes('seconds') && joined.includes('engine rpm (rpm)')) {
    return 'Car Scanner'
  }
  if (joined.includes('obd fusion') || joined.includes('time (sec)')) {
    return 'OBD Fusion'
  }
  return 'Generic CSV'
}

function parseNumericCell(raw: string | undefined): number | null {
  if (!raw) return null
  const cleaned = raw.trim()
  if (!cleaned || cleaned === '-' || cleaned.toLowerCase() === 'n/a' || cleaned.toLowerCase() === 'null') {
    return null
  }
  // Support European decimal commas only when there is no dot and a single comma
  const normalized =
    cleaned.includes(',') && !cleaned.includes('.') && (cleaned.match(/,/g)?.length ?? 0) === 1
      ? cleaned.replace(',', '.')
      : cleaned.replace(/,/g, '')
  const match = normalized.match(/^-?\d+(?:\.\d+)?/)
  if (!match) return null
  const value = Number(match[0])
  return Number.isFinite(value) ? value : null
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100
}

function extractIsoDateFromTimestamp(raw: string | undefined): string | null {
  if (!raw) return null
  const isoMatch = raw.match(/\b(\d{4}-\d{2}-\d{2})\b/)
  if (isoMatch) return isoMatch[1]
  const parsed = new Date(raw)
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear()
    if (year >= 2000 && year <= 2100) {
      const month = String(parsed.getMonth() + 1).padStart(2, '0')
      const day = String(parsed.getDate()).padStart(2, '0')
      return `${year}-${month}-${day}`
    }
  }
  return null
}

function formatTimestampLabel(raw: string | undefined, rowIndex: number): string {
  if (!raw || !raw.trim()) return `#${rowIndex + 1}`
  const trimmed = raw.trim()
  const timeMatch = trimmed.match(/(\d{2}:\d{2}:\d{2})/)
  if (timeMatch) return timeMatch[1]
  return trimmed.slice(0, 16)
}

export function extractDtcCodes(text: string): string[] {
  const matches = text.toUpperCase().match(/\b[PBCU][0-9A-F]{4}\b/g)
  if (!matches) return []
  return [...new Set(matches)]
}

export function computeObdSummaryMetrics(samples: ObdSamplePoint[]): ObdSummaryMetrics {
  const summary: ObdSummaryMetrics = {}

  for (const key of OBD_SENSOR_KEYS) {
    let min = Number.POSITIVE_INFINITY
    let max = Number.NEGATIVE_INFINITY
    let sum = 0
    let count = 0

    for (const sample of samples) {
      const value = sample[key]
      if (value === null || !Number.isFinite(value)) continue
      if (value < min) min = value
      if (value > max) max = value
      sum += value
      count += 1
    }

    if (count > 0) {
      const stats: ObdMetricStats = {
        min: roundTwo(min),
        avg: roundTwo(sum / count),
        max: roundTwo(max),
        count,
      }
      summary[key] = stats
    }
  }

  return summary
}

export function downsampleObdSamples(
  samples: ObdSamplePoint[],
  maxPoints = DEFAULT_MAX_OBD_SAMPLES,
): ObdSamplePoint[] {
  if (samples.length <= maxPoints || maxPoints < 2) {
    return samples
  }

  const result: ObdSamplePoint[] = []
  const step = (samples.length - 1) / (maxPoints - 1)
  for (let i = 0; i < maxPoints; i += 1) {
    const idx = Math.min(samples.length - 1, Math.round(i * step))
    result.push(samples[idx])
  }
  return result
}

export function parseObdCsv(
  csvText: string,
  maxSamples = DEFAULT_MAX_OBD_SAMPLES,
): ParsedObdCsv {
  const rows = parseCsvRows(csvText)
  if (rows.length < 2) {
    throw new Error('CSV must include a header row and at least one data row.')
  }

  const headers = rows[0]
  const mapping = detectColumns(headers)
  const detectedSensors = OBD_SENSOR_KEYS.filter((key) => Boolean(mapping.sensors[key]))

  if (detectedSensors.length === 0 && mapping.dtcIndices.length === 0) {
    throw new Error(
      'No supported OBD-II sensor columns (RPM, Coolant Temp, Speed, Intake Temp, MAF, STFT, LTFT, or DTC) were found in this CSV.',
    )
  }

  const dtcSet = new Set<string>()
  const allSamples: ObdSamplePoint[] = []
  let detectedDate: string | null = null

  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r]
    const rawTs = mapping.timestampIndex !== null ? row[mapping.timestampIndex] : undefined
    if (!detectedDate && rawTs) {
      detectedDate = extractIsoDateFromTimestamp(rawTs)
    }

    for (const dtcIdx of mapping.dtcIndices) {
      const cell = row[dtcIdx]
      if (cell) {
        for (const code of extractDtcCodes(cell)) {
          dtcSet.add(code)
        }
      }
    }

    const readSensor = (key: ObdSensorKey): number | null => {
      const spec = mapping.sensors[key]
      if (!spec) return null
      const parsed = parseNumericCell(row[spec.index])
      if (parsed === null) return null
      if (spec.convertFToC) {
        return roundTwo(((parsed - 32) * 5) / 9)
      }
      if (spec.convertMphToKmh) {
        return roundTwo(parsed * 1.60934)
      }
      return roundTwo(parsed)
    }

    const point: ObdSamplePoint = {
      index: allSamples.length,
      timestampLabel: formatTimestampLabel(rawTs, allSamples.length),
      rpm: readSensor('rpm'),
      coolantTempC: readSensor('coolantTempC'),
      speedKmh: readSensor('speedKmh'),
      intakeTempC: readSensor('intakeTempC'),
      mafGs: readSensor('mafGs'),
      stftPercent: readSensor('stftPercent'),
      ltftPercent: readSensor('ltftPercent'),
    }

    const hasAnyValue = OBD_SENSOR_KEYS.some((key) => point[key] !== null)
    if (hasAnyValue) {
      allSamples.push(point)
    }
  }

  if (allSamples.length === 0 && dtcSet.size === 0) {
    throw new Error('No readable OBD-II numeric readings or DTC codes were found in the CSV rows.')
  }

  const summaryMetrics = computeObdSummaryMetrics(allSamples)
  const samples = downsampleObdSamples(allSamples, maxSamples)

  return {
    sourceApp: detectSourceApp(headers),
    detectedDate,
    rowCount: allSamples.length,
    detectedSensors,
    dtcCodes: [...dtcSet].sort(),
    summaryMetrics,
    samples,
  }
}

/**
 * Generates clearly-labeled example OBD-II CSV data for testing sensor import & charts.
 */
export function generateSampleObdCsv(): string {
  const header =
    'Device Time,Engine RPM(rpm),Engine Coolant Temperature(°C),Speed (OBD)(km/h),Intake Air Temperature(°C),Mass Air Flow Rate(g/s),Fuel Trim Bank 1 Short Term(%),Fuel Trim Bank 1 Long Term(%),DTC'
  const lines = [
    '2026-12-01 08:00:00,780,72,0,31,2.8,0.8,1.6,',
    '2026-12-01 08:01:00,1650,79,28,32,9.4,1.5,1.6,',
    '2026-12-01 08:02:00,2250,86,52,33,18.2,-0.8,1.6,',
    '2026-12-01 08:03:00,2600,89,68,34,24.5,1.2,2.3,',
    '2026-12-01 08:04:00,2100,90,60,34,16.8,-1.5,2.3,',
    '2026-12-01 08:05:00,2950,92,82,35,31.4,2.3,2.3,',
    '2026-12-01 08:06:00,2400,91,70,35,21.0,0.0,1.6,',
    '2026-12-01 08:07:00,1450,90,34,36,8.2,-1.6,1.6,',
    '2026-12-01 08:08:00,820,89,0,37,3.0,0.8,1.6,',
  ]
  return [header, ...lines].join('\n')
}
