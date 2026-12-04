import type { ReactNode } from 'react'
import { Gauge, Languages, Moon, Sun } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/features/auth/useAuth'
import { useLanguage } from '@/features/preferences/useLanguage'
import { useTheme } from '@/features/preferences/useTheme'
import { env } from '@/lib/env'

interface AuthLayoutProps {
  title: string
  description: string
  children: ReactNode
}

export function AuthLayout({ title, description, children }: AuthLayoutProps) {
  const { isConfigured } = useAuth()
  const { resolvedTheme, toggleTheme } = useTheme()
  const { language, toggleLanguage, t } = useLanguage()

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="h-8 px-2.5 text-xs"
          aria-label={t.common.switchLanguage}
          onClick={toggleLanguage}
        >
          <Languages className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{language === 'en' ? 'EN' : 'ID'}</span>
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8"
          aria-label={resolvedTheme === 'dark' ? t.common.switchToLight : t.common.switchToDark}
          onClick={toggleTheme}
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>
      </div>

      <div className="mb-6 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Gauge className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-base font-semibold tracking-tight text-foreground">{env.appName}</p>
          <p className="text-xs text-muted-foreground">{t.common.managementSubtitle}</p>
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!isConfigured ? (
            <Alert variant="warning">
              <p className="font-medium">{t.auth.supabaseMissingTitle}</p>
              <p className="mt-1 text-xs leading-relaxed">{t.auth.supabaseMissingDesc}</p>
            </Alert>
          ) : null}
          {children}
        </CardContent>
      </Card>
    </div>
  )
}
