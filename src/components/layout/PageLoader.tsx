import { Loader2 } from 'lucide-react'
import { useLanguage } from '@/features/preferences/useLanguage'

export function PageLoader() {
  const { t } = useLanguage()

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-muted-foreground"
    >
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      <span>{t.common.loadingView}</span>
    </div>
  )
}
