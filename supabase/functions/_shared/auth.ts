export interface AuthenticatedUser {
  id: string
  email?: string
}

/**
 * Verifies the incoming Supabase JWT against Supabase Auth so only signed-in
 * AutoSense users can invoke AI Edge Functions.
 */
export async function requireAuthenticatedUser(
  req: Request,
): Promise<{ user: AuthenticatedUser } | { error: string; status: number }> {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { error: 'Authentication required. Please sign in first.', status: 401 }
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!supabaseUrl || !supabaseAnonKey) {
    return { error: 'Supabase runtime environment is not configured.', status: 500 }
  }

  const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      apikey: supabaseAnonKey,
    },
  })

  if (!response.ok) {
    return { error: 'Invalid or expired session. Please sign in again.', status: 401 }
  }

  const data = (await response.json()) as { id?: string; email?: string }
  if (!data?.id) {
    return { error: 'Unable to verify authenticated user.', status: 401 }
  }

  return {
    user: {
      id: data.id,
      email: data.email,
    },
  }
}
