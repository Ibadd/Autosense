import { describe, expect, it } from 'vitest'
import { parseEnv } from '@/lib/env'

describe('parseEnv', () => {
  it('returns defaults when environment variables are omitted', () => {
    const result = parseEnv({})

    expect(result).toEqual({
      appName: 'AutoSense',
      supabaseUrl: null,
      supabaseAnonKey: null,
      vapidPublicKey: null,
      isSupabaseConfigured: false,
    })
  })

  it('marks Supabase as configured when both URL and anon key are valid', () => {
    const result = parseEnv({
      VITE_APP_NAME: 'AutoSense Dev',
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'public-anon-key',
    })

    expect(result).toEqual({
      appName: 'AutoSense Dev',
      supabaseUrl: 'https://example.supabase.co',
      supabaseAnonKey: 'public-anon-key',
      vapidPublicKey: null,
      isSupabaseConfigured: true,
    })
  })

  it('treats blank strings as unset', () => {
    const result = parseEnv({
      VITE_SUPABASE_URL: '   ',
      VITE_SUPABASE_ANON_KEY: '',
    })

    expect(result.isSupabaseConfigured).toBe(false)
    expect(result.supabaseUrl).toBeNull()
    expect(result.supabaseAnonKey).toBeNull()
  })

  it('rejects an invalid Supabase URL', () => {
    expect(() =>
      parseEnv({
        VITE_SUPABASE_URL: 'not-a-valid-url',
      }),
    ).toThrow()
  })
})
