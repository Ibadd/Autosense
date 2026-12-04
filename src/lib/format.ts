import { format, isValid, parseISO } from 'date-fns'
import { enUS, id as idLocale } from 'date-fns/locale'
import type { AppLanguage } from '@/lib/i18n/translations'
import type { Vehicle } from '@/types/domain'

function getNumberLocale(language: AppLanguage): string {
  return language === 'id' ? 'id-ID' : 'en-US'
}

function getDateLocale(language: AppLanguage) {
  return language === 'id' ? idLocale : enUS
}

export function formatOdometer(
  km: number | null | undefined,
  language: AppLanguage = 'en',
): string {
  if (km === null || km === undefined || Number.isNaN(km)) {
    return '—'
  }
  return `${new Intl.NumberFormat(getNumberLocale(language)).format(Math.round(km))} km`
}

export function formatDate(
  isoDate: string | null | undefined,
  language: AppLanguage = 'en',
): string {
  if (!isoDate) return '—'
  const parsed = parseISO(isoDate)
  if (!isValid(parsed)) return isoDate
  return format(parsed, language === 'id' ? 'd MMM yyyy' : 'MMM d, yyyy', {
    locale: getDateLocale(language),
  })
}

export function formatMonth(yyyyMm: string, language: AppLanguage = 'en'): string {
  const parsed = parseISO(`${yyyyMm}-01`)
  if (!isValid(parsed)) return yyyyMm
  return format(parsed, 'MMM yyyy', { locale: getDateLocale(language) })
}

export function formatShortDate(
  isoDate: string | null | undefined,
  language: AppLanguage = 'en',
): string {
  if (!isoDate) return '—'
  const parsed = parseISO(isoDate)
  if (!isValid(parsed)) return isoDate
  return format(parsed, language === 'id' ? 'd MMM' : 'MMM d', {
    locale: getDateLocale(language),
  })
}

export function formatCompactNumber(
  value: number,
  language: AppLanguage = 'en',
): string {
  try {
    return new Intl.NumberFormat(getNumberLocale(language), {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value)
  } catch {
    return String(Math.round(value))
  }
}

export function formatCurrency(
  amount: number | null | undefined,
  currencyCode: string | null | undefined = 'USD',
  language: AppLanguage = 'en',
): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return '—'
  }
  const code = currencyCode?.trim().toUpperCase() || 'USD'
  const zeroDecimals = code === 'IDR' || code === 'JPY' || code === 'KRW'
  try {
    return new Intl.NumberFormat(getNumberLocale(language), {
      style: 'currency',
      currency: code,
      maximumFractionDigits: zeroDecimals ? 0 : 2,
    }).format(amount)
  } catch {
    return `${code} ${new Intl.NumberFormat(getNumberLocale(language), {
      maximumFractionDigits: zeroDecimals ? 0 : 2,
    }).format(amount)}`
  }
}

export function getTodayIsoDate(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

export function formatVehicleTitle(
  vehicle: Pick<Vehicle, 'make' | 'model' | 'modelYear' | 'nickname'>,
): string {
  if (vehicle.nickname && vehicle.nickname.trim().length > 0) {
    return vehicle.nickname.trim()
  }
  const parts = [vehicle.modelYear ? String(vehicle.modelYear) : null, vehicle.make, vehicle.model]
  return parts.filter(Boolean).join(' ')
}

export function formatVehicleSubtitle(
  vehicle: Pick<Vehicle, 'make' | 'model' | 'modelYear' | 'variant' | 'nickname'>,
): string {
  const base = [vehicle.modelYear ? String(vehicle.modelYear) : null, vehicle.make, vehicle.model]
    .filter(Boolean)
    .join(' ')
  if (vehicle.nickname && vehicle.nickname.trim().length > 0) {
    return vehicle.variant ? `${base} · ${vehicle.variant}` : base
  }
  return vehicle.variant ?? ''
}
