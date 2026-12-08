import { z } from 'zod'

const envSchema = z.object({
  VITE_APP_NAME: z.string().trim().min(1).default('AutoSense'),
  VITE_SUPABASE_URL: z.string().trim().url().optional(),
  VITE_SUPABASE_ANON_KEY: z.string().trim().min(1).optional(),
  VITE_VAPID_PUBLIC_KEY: z.string().trim().min(1).optional(),
})

export interface AppEnv {
  appName: string
  supabaseUrl: string | null
  supabaseAnonKey: string | null
  vapidPublicKey: string | null
  isSupabaseConfigured: boolean
}

function emptyToUndefined(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function parseEnv(raw: Record<string, unknown>): AppEnv {
  const parsed = envSchema.parse({
    VITE_APP_NAME: emptyToUndefined(raw.VITE_APP_NAME),
    VITE_SUPABASE_URL: emptyToUndefined(raw.VITE_SUPABASE_URL),
    VITE_SUPABASE_ANON_KEY: emptyToUndefined(raw.VITE_SUPABASE_ANON_KEY),
    VITE_VAPID_PUBLIC_KEY: emptyToUndefined(raw.VITE_VAPID_PUBLIC_KEY),
  })

  const supabaseUrl = parsed.VITE_SUPABASE_URL ?? null
  const supabaseAnonKey = parsed.VITE_SUPABASE_ANON_KEY ?? null
  const vapidPublicKey = parsed.VITE_VAPID_PUBLIC_KEY ?? null

  return {
    appName: parsed.VITE_APP_NAME,
    supabaseUrl,
    supabaseAnonKey,
    vapidPublicKey,
    isSupabaseConfigured: Boolean(supabaseUrl && supabaseAnonKey),
  }
}

export const env: AppEnv = parseEnv(import.meta.env)
