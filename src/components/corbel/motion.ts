export const CORBEL_EXPO = [0.16, 1, 0.3, 1] as const
export const CORBEL_IN_OUT = [0.65, 0, 0.35, 1] as const
export const CORBEL_EASE = [0.22, 1, 0.36, 1] as const

export function fillPercentFromBottom(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 100
  return Math.max(0, Math.min(100, (1 - value / max) * 100))
}
