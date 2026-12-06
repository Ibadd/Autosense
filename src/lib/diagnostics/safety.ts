import type {
  DeterministicSafetyFlag,
  ObdImportSession,
  SafetyTriageLevel,
} from '@/types/domain'

export const SYMPTOM_TAG_IDS = [
  'check_engine_light',
  'flashing_cel',
  'overheating',
  'brake_issue',
  'oil_pressure_light',
  'fluid_leak',
  'smoke_or_smell',
  'vibration_or_noise',
  'rough_idle_or_misfire',
  'hard_start_or_battery',
  'transmission_slip',
  'steering_pull',
] as const

export type SymptomTagId = (typeof SYMPTOM_TAG_IDS)[number]

const CRITICAL_TAGS = new Set<SymptomTagId>([
  'flashing_cel',
  'overheating',
  'brake_issue',
  'oil_pressure_light',
])

const WARNING_TAGS = new Set<SymptomTagId>([
  'check_engine_light',
  'fluid_leak',
  'smoke_or_smell',
  'rough_idle_or_misfire',
  'transmission_slip',
  'steering_pull',
])

const CRITICAL_TEXT_PATTERNS: ReadonlyArray<{
  code: string
  pattern: RegExp
  title: string
  detail: string
}> = [
  {
    code: 'text_brake_failure',
    pattern: /\b(brake(s)?\s*(fail|failed|loss|gone|spongy|no\s*brake|floor)|rem\s*(blong|tidak\s*pakem|hilang|kosong))\b/i,
    title: 'Potential braking safety hazard reported',
    detail: 'Do not drive the vehicle if braking performance is compromised; arrange a tow or mobile mechanic.',
  },
  {
    code: 'text_overheating',
    pattern: /\b(overheat(ing|ed)?|red\s*temp|steam\s*from\s*hood|kepanasan|mesin\s*overheat|temperatur\s*merah|asap\s*kap)\b/i,
    title: 'Possible engine overheating reported',
    detail: 'Driving an overheating engine risks severe engine damage. Pull over safely and allow the engine to cool completely before any visual check.',
  },
  {
    code: 'text_oil_pressure',
    pattern: /\b(oil\s*pressure|low\s*oil\s*light|red\s*oil|tekanan\s*oli|lampu\s*oli\s*merah)\b/i,
    title: 'Possible low oil pressure indicator reported',
    detail: 'Running an engine with low oil pressure can cause rapid bearing failure. Stop the engine safely and verify oil level/pressure.',
  },
  {
    code: 'text_fuel_or_fire',
    pattern: /\b(fuel\s*leak|gas\s*smell|bensin\s*bocor|bau\s*bensin\s*menyengat|burning\s*wire|api|fire)\b/i,
    title: 'Possible fuel leak or burning hazard reported',
    detail: 'Fuel leaks or electrical burning smells pose a fire risk. Avoid starting or driving the vehicle until inspected.',
  },
  {
    code: 'text_flashing_cel',
    pattern: /\b(flashing\s*(check\s*engine|cel|mil)|check\s*engine\s*berkedip)\b/i,
    title: 'Flashing Check Engine Light reported',
    detail: 'A flashing malfunction indicator often signals an active misfire that can damage the catalytic converter.',
  },
]

const CRITICAL_DTCS = new Set(['P0217', 'P0524', 'P0521', 'P0522', 'P0523'])

const TRIAGE_RANK: Record<SafetyTriageLevel, number> = {
  monitor_and_plan: 0,
  inspect_soon: 1,
  stop_driving_now: 2,
}

export function mergeSafetyTriage(
  deterministic: SafetyTriageLevel,
  proposed: SafetyTriageLevel,
): SafetyTriageLevel {
  return TRIAGE_RANK[deterministic] >= TRIAGE_RANK[proposed] ? deterministic : proposed
}

export function parseManualDtcCodes(raw: string): string[] {
  const matches = raw.toUpperCase().match(/\b[PBCU][0-9A-F]{4}\b/g) ?? []
  return Array.from(new Set(matches)).slice(0, 25)
}

export function evaluateDeterministicSafety(input: {
  symptoms: string
  symptomTags: SymptomTagId[]
  dtcCodes: string[]
  obdSession?: ObdImportSession | null
}): {
  minimumTriage: SafetyTriageLevel
  flags: DeterministicSafetyFlag[]
} {
  const flags: DeterministicSafetyFlag[] = []
  const seenCodes = new Set<string>()

  const pushFlag = (flag: DeterministicSafetyFlag) => {
    if (seenCodes.has(flag.code)) return
    seenCodes.add(flag.code)
    flags.push(flag)
  }

  for (const tag of input.symptomTags) {
    if (CRITICAL_TAGS.has(tag)) {
      pushFlag({
        code: `tag_${tag}`,
        severity: 'critical',
        title: `Critical indicator selected (${tag.replace(/_/g, ' ')})`,
        detail:
          'Avoid driving until a qualified technician inspects the underlying system or confirms it is safe to operate.',
      })
    } else if (WARNING_TAGS.has(tag)) {
      pushFlag({
        code: `tag_${tag}`,
        severity: 'warning',
        title: `Inspection indicator selected (${tag.replace(/_/g, ' ')})`,
        detail: 'Schedule a physical workshop inspection soon to prevent secondary wear.',
      })
    }
  }

  const trimmedSymptoms = input.symptoms.trim()
  for (const rule of CRITICAL_TEXT_PATTERNS) {
    if (rule.pattern.test(trimmedSymptoms)) {
      pushFlag({
        code: rule.code,
        severity: 'critical',
        title: rule.title,
        detail: rule.detail,
      })
    }
  }

  const allDtcs = Array.from(
    new Set([...input.dtcCodes, ...(input.obdSession?.dtcCodes ?? [])]),
  )

  for (const code of allDtcs) {
    if (CRITICAL_DTCS.has(code)) {
      pushFlag({
        code: `dtc_${code}`,
        severity: 'critical',
        title: `High-priority OBD-II code present (${code})`,
        detail:
          'This diagnostic trouble code is associated with temperature or oil-pressure protection limits. Stop driving and have the vehicle inspected.',
      })
    } else if (/^P030[0-8]$/.test(code)) {
      pushFlag({
        code: 'dtc_misfire',
        severity: 'warning',
        title: `Misfire-related DTC logged (${code})`,
        detail:
          'Continued driving under active misfire can overheat the exhaust catalyst. Arrange a workshop check promptly.',
      })
    } else if (code.startsWith('C')) {
      pushFlag({
        code: `dtc_${code}`,
        severity: 'warning',
        title: `Chassis/ABS/stability code logged (${code})`,
        detail:
          'Chassis codes can affect braking or stability assistance. Verify safe braking behavior and inspect soon.',
      })
    }
  }

  const coolantMax = input.obdSession?.summaryMetrics.coolantTempC?.max
  if (typeof coolantMax === 'number' && Number.isFinite(coolantMax)) {
    if (coolantMax >= 105) {
      pushFlag({
        code: 'obd_coolant_critical',
        severity: 'critical',
        title: `Elevated coolant temperature in OBD log (${coolantMax.toFixed(1)} °C)`,
        detail:
          'Recorded coolant temperature reached >= 105 °C. Have the cooling system pressure-tested and inspected before sustained driving.',
      })
    } else if (coolantMax >= 100) {
      pushFlag({
        code: 'obd_coolant_warning',
        severity: 'warning',
        title: `Warm coolant peak in OBD log (${coolantMax.toFixed(1)} °C)`,
        detail:
          'Coolant temperature peaked at 100–104.9 °C. Monitor carefully and inspect cooling fan/thermostat operation.',
      })
    }
  }

  const ltft = input.obdSession?.summaryMetrics.ltftPercent
  if (ltft && (Math.abs(ltft.min) >= 15 || Math.abs(ltft.max) >= 15)) {
    pushFlag({
      code: 'obd_ltft_warning',
      severity: 'warning',
      title: `Wide long-term fuel trim in OBD log (${ltft.min.toFixed(1)}% to ${ltft.max.toFixed(1)}%)`,
      detail:
        'Fuel trim excursions beyond ±15% warrant physical inspection for vacuum leaks, sensor drift, or fuel delivery issues.',
    })
  }

  const hasCritical = flags.some((f) => f.severity === 'critical')
  const hasWarning = flags.some((f) => f.severity === 'warning') || allDtcs.length > 0

  const minimumTriage: SafetyTriageLevel = hasCritical
    ? 'stop_driving_now'
    : hasWarning
      ? 'inspect_soon'
      : 'monitor_and_plan'

  return { minimumTriage, flags }
}
