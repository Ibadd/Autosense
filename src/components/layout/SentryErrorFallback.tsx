import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface SentryErrorFallbackProps {
  error: unknown
  resetError: () => void
}

function detectLanguage(): 'id' | 'en' {
  if (typeof window === 'undefined') return 'en'
  try {
    const stored = window.localStorage.getItem('autosense:language')
    if (stored === 'id' || stored === 'en') return stored
  } catch {
    // Ignore storage errors
  }
  return document.documentElement.lang === 'id' ? 'id' : 'en'
}

export function SentryErrorFallback({ error, resetError }: SentryErrorFallbackProps) {
  const isIndonesian = detectLanguage() === 'id'
  const message = error instanceof Error && error.message ? error.message : null

  const title = isIndonesian ? 'Terjadi kesalahan tak terduga' : 'Something went wrong'
  const description = isIndonesian
    ? 'Layar ini mengalami gangguan. Data kendaraan Anda tetap aman, silakan muat ulang halaman untuk melanjutkan.'
    : 'An unexpected error interrupted the app. Your saved vehicle data is safe—reload the page to continue.'
  const retryLabel = isIndonesian ? 'Coba lagi' : 'Try again'
  const reloadLabel = isIndonesian ? 'Muat Ulang' : 'Reload'

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-background p-4 text-foreground">
      <div className="cb-mesh" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      <Card className="cb-float relative z-10 w-full max-w-md">
        <CardHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-status-overdue text-status-overdue-foreground">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {message ? (
            <p className="rounded-xl border border-[var(--cb-line)] bg-[var(--cb-well)] px-3 py-2 font-mono text-xs text-muted-foreground">
              {message}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={resetError}>
              {retryLabel}
            </Button>
            <Button onClick={() => window.location.reload()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {reloadLabel}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
