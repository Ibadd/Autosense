import { useState } from 'react'
import { RefreshCw, WifiOff, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/features/preferences/useLanguage'
import { SyncQueueStatus } from '@/features/pwa/SyncQueueStatus'
import { usePwa } from '@/features/pwa/usePwa'

export function PwaStatusBanners() {
  const { t } = useLanguage()
  const { isOnline, updateAvailable, applyUpdate } = usePwa()
  const [dismissedUpdate, setDismissedUpdate] = useState(false)

  return (
    <>
      {!isOnline ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 border-b border-border bg-status-soon px-4 py-2 text-xs font-medium text-status-soon-foreground"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t.pwa.offlineBanner}</span>
        </div>
      ) : null}

      <SyncQueueStatus variant="mobile-strip" />

      {updateAvailable && !dismissedUpdate ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-20 left-4 z-50 flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/95 p-3.5 text-xs shadow-xl backdrop-blur-md sm:left-auto sm:max-w-sm lg:bottom-4"
          style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <div className="min-w-0">
            <p className="font-semibold text-foreground">{t.pwa.updateReadyTitle}</p>
            <p className="mt-0.5 text-muted-foreground">{t.pwa.updateReadyDesc}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button size="sm" onClick={applyUpdate}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {t.pwa.reloadBtn}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={t.common.close}
              onClick={() => setDismissedUpdate(true)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : null}
    </>
  )
}
