import { Loader2 } from 'lucide-react'
import { useLanguage } from '@/features/preferences/useLanguage'

export function PageLoader() {
  const { t } = useLanguage()

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[40vh] items-center justify-center"
    >
      <div className="inline-flex items-center gap-2.5 rounded-full border border-border/70 bg-card px-4 py-2 text-sm text-muted-foreground shadow-2xs">
        <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
        <span>{t.common.loadingView}</span>
      </div>
    </div>
  )
}
