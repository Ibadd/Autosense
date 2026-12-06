import { DEFAULT_MAX_OBD_SAMPLES, OBD_SENSOR_KEYS } from '@/lib/obd/parser'
import type {
  ObdMetricStats,
  ObdSamplePoint,
  ObdSensorKey,
  ObdSummaryMetrics,
} from '@/types/domain'

export type ElmPidCode = '010C' | '0105' | '010D' | '010F' | '0110' | '0106' | '0107'

export const ELM_PID_TO_SENSOR: Record<ElmPidCode, ObdSensorKey> = {
  '010C': 'rpm',
  '0105': 'coolantTempC',
  '010D': 'speedKmh',
  '010F': 'intakeTempC',
  '0110': 'mafGs',
  '0106': 'stftPercent',
  '0107': 'ltftPercent',
}

export const ELM_INIT_COMMANDS: ReadonlyArray<string> = [
  'ATZ',
  'ATE0',
  'ATL0',
  'ATS0',
  'ATH0',
  'ATSP0',
]

export const ELM_BLE_SERVICE_UUIDS: ReadonlyArray<string> = [
  '0000fff0-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
]

export interface LiveObdCapabilities {
  webBluetooth: boolean
  webSerial: boolean
  isSecureContext: boolean
}

export function detectLiveObdCapabilities(): LiveObdCapabilities {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { webBluetooth: false, webSerial: false, isSecureContext: false }
  }
  const nav = navigator as Navigator & {
    bluetooth?: unknown
    serial?: unknown
  }
  return {
    webBluetooth: Boolean(nav.bluetooth),
    webSerial: Boolean(nav.serial),
    isSecureContext: Boolean(window.isSecureContext),
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * Extracts raw hex bytes from an ELM327 ASCII response for a given Mode (+ optional PID).
 * Handles both spaced ("41 0C 1A F8") and compact ("410C1AF8") responses and strips
 * adapter prompts (`>`), `SEARCHING...`, and echo lines.
 */
export function parseElmHexBytes(
  rawResponse: string,
  expectedResponseModeHex: string,
  expectedPidHex?: string,
): number[] | null {
  const cleaned = rawResponse
    .toUpperCase()
    .replace(/SEARCHING\.*/g, '')
    .replace(/>/g, '')
    .trim()

  if (!cleaned || cleaned.includes('NO DATA') || cleaned.includes('ERROR') || cleaned.includes('UNABLE')) {
    return null
  }

  const lines = cleaned
    .split(/[\r\n]+/)
    .map((line) => line.replace(/[^0-9A-F]/g, ''))
    .filter((line) => line.length >= 4)

  const prefix = `${expectedResponseModeHex.toUpperCase()}${expectedPidHex ? expectedPidHex.toUpperCase() : ''}`

  for (const hexLine of lines) {
    const idx = hexLine.indexOf(prefix)
    if (idx === -1) continue
    const payloadHex = hexLine.slice(idx + prefix.length)
    if (payloadHex.length < 2) continue
    const bytes: number[] = []
    for (let i = 0; i + 1 < payloadHex.length; i += 2) {
      const value = Number.parseInt(payloadHex.slice(i, i + 2), 16)
      if (!Number.isNaN(value)) {
        bytes.push(value)
      }
    }
    if (bytes.length > 0) return bytes
  }

  return null
}

/**
 * Decodes standard SAE J1979 Mode 01 PID payloads into AutoSense metric units.
 */
export function decodePidValue(pid: ElmPidCode, rawResponse: string): number | null {
  const pidHex = pid.slice(2, 4)
  const bytes = parseElmHexBytes(rawResponse, '41', pidHex)
  if (!bytes || bytes.length === 0) return null

  const [a, b] = bytes
  switch (pid) {
    case '010C':
      if (b === undefined) return null
      return round2((a * 256 + b) / 4)
    case '0105':
    case '010F':
      return round2(a - 40)
    case '010D':
      return round2(a)
    case '0110':
      if (b === undefined) return null
      return round2((a * 256 + b) / 100)
    case '0106':
    case '0107':
      return round2(((a - 128) * 100) / 128)
    default:
      return null
  }
}

const DTC_PREFIXES = ['P', 'C', 'B', 'U'] as const

/**
 * Decodes Mode 03 (`03` -> `43 ...`) Diagnostic Trouble Codes per SAE J2012.
 */
export function decodeMode03Dtcs(rawResponse: string): string[] {
  const cleaned = rawResponse
    .toUpperCase()
    .replace(/SEARCHING\.*/g, '')
    .replace(/>/g, '')
    .trim()

  if (!cleaned || cleaned.includes('NO DATA') || cleaned.includes('ERROR')) {
    return []
  }

  const codes = new Set<string>()
  const lines = cleaned
    .split(/[\r\n]+/)
    .map((line) => line.replace(/[^0-9A-F]/g, ''))
    .filter((line) => line.length >= 4)

  for (const hexLine of lines) {
    const idx = hexLine.indexOf('43')
    if (idx === -1) continue
    let payload = hexLine.slice(idx + 2)
    // CAN ISO-TP responses often prefix a 1-byte DTC count before 2-byte pairs (odd number of bytes)
    if (payload.length % 4 === 2 && payload.length >= 6) {
      payload = payload.slice(2)
    }
    for (let i = 0; i + 3 < payload.length; i += 4) {
      const pair = payload.slice(i, i + 4)
      if (pair === '0000') continue
      const firstByte = Number.parseInt(pair.slice(0, 2), 16)
      const secondByte = Number.parseInt(pair.slice(2, 4), 16)
      if (Number.isNaN(firstByte) || Number.isNaN(secondByte)) continue

      const prefix = DTC_PREFIXES[(firstByte & 0xc0) >> 6]
      const secondDigit = (firstByte & 0x30) >> 4
      const thirdDigit = (firstByte & 0x0f).toString(16).toUpperCase()
      const rest = secondByte.toString(16).toUpperCase().padStart(2, '0')
      const code = `${prefix}${secondDigit}${thirdDigit}${rest}`
      if (/^[PBCU][0-9A-F]{4}$/.test(code)) {
        codes.add(code)
      }
    }
  }

  return Array.from(codes).sort()
}

export function computeSummaryFromSamples(samples: ObdSamplePoint[]): ObdSummaryMetrics {
  const summary: ObdSummaryMetrics = {}
  for (const key of OBD_SENSOR_KEYS) {
    let min = Infinity
    let max = -Infinity
    let sum = 0
    let count = 0
    for (const s of samples) {
      const val = s[key]
      if (val === null || !Number.isFinite(val)) continue
      if (val < min) min = val
      if (val > max) max = val
      sum += val
      count += 1
    }
    if (count > 0) {
      const stats: ObdMetricStats = {
        min: round2(min),
        avg: round2(sum / count),
        max: round2(max),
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
  if (samples.length <= maxPoints) return samples
  const step = samples.length / maxPoints
  const out: ObdSamplePoint[] = []
  for (let i = 0; i < maxPoints; i += 1) {
    const idx = Math.min(samples.length - 1, Math.floor(i * step))
    out.push(samples[idx])
  }
  return out
}

export type SimulatorScenario = 'normal_drive' | 'warm_coolant_dtc_demo'

export function createSimulatorSample(
  step: number,
  scenario: SimulatorScenario,
): { sample: ObdSamplePoint; dtcCodes: string[] } {
  const wave = Math.sin(step * 0.45)
  const cruise = Math.max(0, Math.sin(step * 0.2))
  const seconds = step * 2
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0')
  const secs = String(seconds % 60).padStart(2, '0')

  if (scenario === 'warm_coolant_dtc_demo') {
    const coolant = round2(Math.min(106.5, 92 + step * 0.8 + wave * 1.1))
    const rpm = round2(880 + cruise * 2100 + wave * 90)
    const speed = round2(Math.max(0, cruise * 68 + wave * 5))
    return {
      sample: {
        index: step,
        timestampLabel: `00:${mins}:${secs}`,
        rpm,
        coolantTempC: coolant,
        speedKmh: speed,
        intakeTempC: round2(41 + wave * 2.5),
        mafGs: round2(4.2 + cruise * 18.5),
        stftPercent: round2(6.5 + wave * 4.2),
        ltftPercent: round2(15.6 + wave * 0.8),
      },
      dtcCodes: ['P0171', 'P0300'],
    }
  }

  return {
    sample: {
      index: step,
      timestampLabel: `00:${mins}:${secs}`,
      rpm: round2(780 + cruise * 1850 + wave * 75),
      coolantTempC: round2(Math.min(91, 82 + step * 0.45 + wave * 0.6)),
      speedKmh: round2(Math.max(0, cruise * 72 + wave * 4)),
      intakeTempC: round2(33 + wave * 1.8),
      mafGs: round2(3.1 + cruise * 15.8),
      stftPercent: round2(0.8 + wave * 2.4),
      ltftPercent: round2(-1.4 + wave * 0.5),
    },
    dtcCodes: [],
  }
}

export interface Elm327Connection {
  mode: 'ble' | 'serial'
  deviceLabel: string
  sendCommand: (command: string, timeoutMs?: number) => Promise<string>
  disconnect: () => Promise<void>
}

interface SerialPortLike {
  open: (options: { baudRate: number }) => Promise<void>
  close: () => Promise<void>
  readable: ReadableStream<Uint8Array> | null
  writable: WritableStream<Uint8Array> | null
}

interface BluetoothCharacteristicLike {
  properties: { write?: boolean; writeWithoutResponse?: boolean; notify?: boolean; indicate?: boolean }
  startNotifications: () => Promise<BluetoothCharacteristicLike>
  stopNotifications?: () => Promise<void>
  addEventListener: (event: string, listener: (e: Event) => void) => void
  removeEventListener: (event: string, listener: (e: Event) => void) => void
  writeValue: (value: BufferSource) => Promise<void>
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>
  value?: DataView
}

interface BluetoothGattServiceLike {
  getCharacteristics: () => Promise<BluetoothCharacteristicLike[]>
}

interface BluetoothDeviceLike {
  name?: string
  gatt?: {
    connected: boolean
    connect: () => Promise<{
      getPrimaryServices: () => Promise<BluetoothGattServiceLike[]>
      disconnect: () => void
    }>
    disconnect: () => void
  }
}

export async function connectSerialElm327(): Promise<Elm327Connection> {
  const nav = navigator as Navigator & {
    serial?: { requestPort: () => Promise<SerialPortLike> }
  }
  if (!nav.serial) {
    throw new Error('Web Serial API is not supported in this browser. Use Chrome or Edge on desktop.')
  }

  const port = await nav.serial.requestPort()
  await port.open({ baudRate: 38400 })

  const encoder = new TextEncoder()
  const decoder = new TextDecoder()

  const sendCommand = async (command: string, timeoutMs = 2500): Promise<string> => {
    if (!port.writable || !port.readable) {
      throw new Error('Serial port streams are unavailable.')
    }
    const writer = port.writable.getWriter()
    try {
      await writer.write(encoder.encode(`${command}\r`))
    } finally {
      writer.releaseLock()
    }

    const reader = port.readable.getReader()
    let buffer = ''
    const deadline = Date.now() + timeoutMs
    try {
      while (Date.now() < deadline) {
        const remaining = Math.max(50, deadline - Date.now())
        const chunk = await Promise.race([
          reader.read(),
          new Promise<{ value: undefined; done: true }>((resolve) =>
            setTimeout(() => resolve({ value: undefined, done: true }), remaining),
          ),
        ])
        if (chunk.value) {
          buffer += decoder.decode(chunk.value, { stream: true })
          if (buffer.includes('>')) break
        }
        if (chunk.done) break
      }
    } finally {
      try {
        await reader.cancel()
      } catch {
        // Ignore cancel errors on closed reader
      }
      reader.releaseLock()
    }
    return buffer
  }

  for (const cmd of ELM_INIT_COMMANDS) {
    await sendCommand(cmd, 2000).catch(() => '')
  }

  return {
    mode: 'serial',
    deviceLabel: 'USB / Serial ELM327',
    sendCommand,
    disconnect: async () => {
      try {
        await port.close()
      } catch {
        // Ignore close errors
      }
    },
  }
}

export async function connectBluetoothElm327(): Promise<Elm327Connection> {
  const nav = navigator as Navigator & {
    bluetooth?: {
      requestDevice: (options: {
        acceptAllDevices: boolean
        optionalServices: string[]
      }) => Promise<BluetoothDeviceLike>
    }
  }
  if (!nav.bluetooth) {
    throw new Error(
      'Web Bluetooth API is not supported in this browser. Use Chrome/Edge on desktop or Android, or try Simulator Mode.',
    )
  }

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [...ELM_BLE_SERVICE_UUIDS],
  })

  if (!device.gatt) {
    throw new Error('Selected Bluetooth device does not expose GATT services.')
  }

  const server = await device.gatt.connect()
  const services = await server.getPrimaryServices()

  let writeChar: BluetoothCharacteristicLike | null = null
  let notifyChar: BluetoothCharacteristicLike | null = null

  for (const service of services) {
    const chars = await service.getCharacteristics()
    for (const ch of chars) {
      if (!writeChar && (ch.properties.write || ch.properties.writeWithoutResponse)) {
        writeChar = ch
      }
      if (!notifyChar && (ch.properties.notify || ch.properties.indicate)) {
        notifyChar = ch
      }
    }
    if (writeChar && notifyChar) break
  }

  if (!writeChar || !notifyChar) {
    server.disconnect()
    throw new Error(
      'Connected Bluetooth device did not expose compatible ELM327 BLE UART write/notify characteristics.',
    )
  }

  await notifyChar.startNotifications()

  const encoder = new TextEncoder()
  const decoder = new TextDecoder()

  const sendCommand = async (command: string, timeoutMs = 2500): Promise<string> => {
    let buffer = ''
    return new Promise<string>((resolve, reject) => {
      let settled = false
      const cleanup = () => {
        notifyChar?.removeEventListener('characteristicvaluechanged', onData)
        clearTimeout(timer)
      }
      const finish = (value: string) => {
        if (settled) return
        settled = true
        cleanup()
        resolve(value)
      }
      const onData = (event: Event) => {
        const target = event.target as BluetoothCharacteristicLike | null
        if (!target?.value) return
        buffer += decoder.decode(target.value)
        if (buffer.includes('>')) {
          finish(buffer)
        }
      }
      const timer = setTimeout(() => finish(buffer), timeoutMs)
      notifyChar.addEventListener('characteristicvaluechanged', onData)

      const encoded = encoder.encode(`${command}\r`)
      const writePromise =
        writeChar.properties.writeWithoutResponse && writeChar.writeValueWithoutResponse
          ? writeChar.writeValueWithoutResponse(encoded)
          : writeChar.writeValue(encoded)

      writePromise.catch((err) => {
        if (settled) return
        settled = true
        cleanup()
        reject(err instanceof Error ? err : new Error('Failed to write ELM327 command.'))
      })
    })
  }

  for (const cmd of ELM_INIT_COMMANDS) {
    await sendCommand(cmd, 2000).catch(() => '')
  }

  return {
    mode: 'ble',
    deviceLabel: device.name?.trim() || 'BLE ELM327 Adapter',
    sendCommand,
    disconnect: async () => {
      try {
        await notifyChar?.stopNotifications?.()
      } catch {
        // Ignore stop notification error
      }
      try {
        server.disconnect()
      } catch {
        // Ignore disconnect error
      }
    },
  }
}

export async function pollElm327Sample(
  conn: Elm327Connection,
  index: number,
): Promise<ObdSamplePoint> {
  const pids: ElmPidCode[] = ['010C', '0105', '010D', '010F', '0110', '0106', '0107']
  const now = new Date()
  const timestampLabel = now.toTimeString().slice(0, 8)
  const sample: ObdSamplePoint = {
    index,
    timestampLabel,
    rpm: null,
    coolantTempC: null,
    speedKmh: null,
    intakeTempC: null,
    mafGs: null,
    stftPercent: null,
    ltftPercent: null,
  }

  for (const pid of pids) {
    try {
      const raw = await conn.sendCommand(pid, 1200)
      const decoded = decodePidValue(pid, raw)
      sample[ELM_PID_TO_SENSOR[pid]] = decoded
    } catch {
      // Skip unsupported PID without aborting the live session
    }
  }

  return sample
}
