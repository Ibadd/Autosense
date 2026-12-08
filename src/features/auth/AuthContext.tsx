import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthContextValue } from '@/features/auth/useAuth'
import { env } from '@/lib/env'
import { unsubscribeLocalPush } from '@/lib/notifications/engine'
import { clearAllOfflineCaches } from '@/lib/pwa/offlineCache'
import { requireSupabase, supabase } from '@/lib/supabase'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(supabase))

  useEffect(() => {
    if (!supabase) {
      return
    }

    let isMounted = true

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!isMounted) return
        setSession(data.session)
        setIsLoading(false)
      })
      .catch(() => {
        if (!isMounted) return
        setSession(null)
        setIsLoading(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return
      setSession(nextSession)
      setIsLoading(false)
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      isLoading,
      isConfigured: env.isSupabaseConfigured,
      async signIn(email: string, password: string) {
        const client = requireSupabase()
        const { error } = await client.auth.signInWithPassword({ email, password })
        if (error) throw error
      },
      async signUp(email: string, password: string) {
        const client = requireSupabase()
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/dashboard`,
          },
        })
        if (error) throw error
        return { needsEmailConfirmation: !data.session }
      },
      async signOut() {
        await unsubscribeLocalPush()
        clearAllOfflineCaches()
        const client = requireSupabase()
        const { error } = await client.auth.signOut()
        if (error) throw error
      },
      async resetPassword(email: string) {
        const client = requireSupabase()
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/login`,
        })
        if (error) throw error
      },
    }),
    [session, isLoading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
