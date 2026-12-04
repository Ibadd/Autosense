import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { env } from '@/lib/env'

export function SettingsPage() {
  return (
    <div>
      <PageHeader
        title="Settings"
        description="Account, regional currency, and default due-soon threshold preferences."
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Environment Configuration</CardTitle>
            <CardDescription>
              Supabase credentials are loaded only from public Vite environment variables.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Application Name</span>
              <span className="font-medium">{env.appName}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Supabase Connection</span>
              <Badge variant={env.isSupabaseConfigured ? 'ok' : 'unknown'}>
                {env.isSupabaseConfigured ? 'Configured' : 'Not configured yet'}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Regional & Reminder Defaults</CardTitle>
            <CardDescription>
              Editable user preferences will persist to the user_profiles table in Phase 1.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>Distance unit: Kilometers (km)</p>
            <p>Currency & due-soon thresholds: Configurable per account in Phase 1</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
