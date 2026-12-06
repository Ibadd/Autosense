import { z } from 'zod'
import type { Database } from '@/lib/database.types'
import { toError } from '@/lib/errors'
import { requireSupabase } from '@/lib/supabase'
import type { UserProfile } from '@/types/domain'

type ProfileRow = Database['public']['Tables']['user_profiles']['Row']

export const profileSettingsSchema = z.object({
  defaultCurrency: z
    .string()
    .trim()
    .min(3, 'Use a 3-letter currency code (e.g. USD, IDR)')
    .max(10, 'Currency code is too long')
    .transform((val) => val.toUpperCase()),
  defaultDueSoonKm: z
    .union([z.string(), z.number()])
    .transform((val) => (typeof val === 'string' ? Number(val.trim()) : val))
    .refine((val) => Number.isInteger(val) && val >= 0 && val <= 100_000, {
      message: 'Enter a whole number of kilometers (0 or greater)',
    }),
  defaultDueSoonDays: z
    .union([z.string(), z.number()])
    .transform((val) => (typeof val === 'string' ? Number(val.trim()) : val))
    .refine((val) => Number.isInteger(val) && val >= 0 && val <= 365, {
      message: 'Enter a whole number of days (0 to 365)',
    }),
  remindersEnabled: z.boolean().default(true),
  browserNotificationsEnabled: z.boolean().default(false),
})

export type ProfileSettingsInput = z.input<typeof profileSettingsSchema>
export type ProfileSettingsValues = z.output<typeof profileSettingsSchema>

function mapProfileRow(row: ProfileRow): UserProfile {
  return {
    userId: row.user_id,
    defaultCurrency: row.default_currency,
    defaultDueSoonKm: row.default_due_soon_km,
    defaultDueSoonDays: row.default_due_soon_days,
    remindersEnabled: row.reminders_enabled ?? true,
    browserNotificationsEnabled: row.browser_notifications_enabled ?? false,
    planTier: row.plan_tier === 'pro' ? 'pro' : 'free',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw toError(error, 'Failed to update account settings.')
  return data ? mapProfileRow(data) : null
}

export async function upsertUserProfile(
  userId: string,
  values: ProfileSettingsValues,
): Promise<UserProfile> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('user_profiles')
    .upsert(
      {
        user_id: userId,
        default_currency: values.defaultCurrency,
        default_due_soon_km: values.defaultDueSoonKm,
        default_due_soon_days: values.defaultDueSoonDays,
        reminders_enabled: values.remindersEnabled,
        browser_notifications_enabled: values.browserNotificationsEnabled,
      },
      { onConflict: 'user_id' },
    )
    .select('*')
    .single()

  if (error) throw toError(error, 'Failed to update account settings.')
  return mapProfileRow(data)
}
