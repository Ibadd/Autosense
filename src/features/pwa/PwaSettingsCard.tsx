import { useState } from 'react'
import { Download, RefreshCw, Smartphone, Trash2, Wifi, WifiOff } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/features/preferences/useLanguage'
import { SyncQueueStatus } from '@/features/pwa/SyncQueueStatus'
import { usePwa } from '@/features/pwa/usePwa'

function formatKb(bytes: number): string {
  if (bytes <= 0) return '0 KB'
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function PwaSettingsCard() {
  const { t } = useLanguage()
  const {
    isOnline,
    isStandalone,
    isIosSafari,
    canInstall,
    swSupported,
    updateAvailable,
    offlineCacheStats,
    promptInstall,
    applyUpdate,
    checkForUpdates,
    clearOfflineCache,
  } = usePwa()

  const [notice, setNotice] = useState<string | null>(null)
  const [checkingUpdate, setCheckingUpdate] = useState(false)

  const handleInstall = async () => {
    setNotice(null)
    const outcome = await promptInstall()
    if (outcome === 'accepted') {
      setNotice(t.pwa.installAcceptedNotice)
    }
  }

  const handleCheckUpdate = async () => {
    setNotice(null)
    setCheckingUpdate(true)
    try {
      const found = await checkForUpdates()
      setNotice(found ? t.pwa.updateReadyTitle : t.pwa.upToDateNotice)
    } finally {
      setCheckingUpdate(false)
    }
  }

  const handleClearCache = () => {
    clearOfflineCache()
    setNotice(t.pwa.cacheClearedNotice)
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-primary" aria-hidden="true" />
            <CardTitle>{t.pwa.cardTitle}</CardTitle>
          </div>
          <CardDescription>{t.pwa.cardDesc}</CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={isOnline ? 'ok' : 'soon'}>
            {isOnline ? (
              <Wifi className="mr-1 h-3 w-3" aria-hidden="true" />
            ) : (
              <WifiOff className="mr-1 h-3 w-3" aria-hidden="true" />
            )}
            {isOnline ? t.pwa.onlineBadge : t.pwa.offlineBadge}
          </Badge>
          <Badge variant={isStandalone ? 'ok' : 'secondary'}>
            {isStandalone ? t.pwa.installedBadge : t.pwa.browserModeBadge}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 text-sm">
        {notice ? <Alert variant="success">{notice}</Alert> : null}

        <SyncQueueStatus variant="sidebar" />

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border/60 bg-muted/25 p-3.5 text-xs">
            <p className="font-semibold text-foreground">{t.pwa.installSectionTitle}</p>
            <p className="mt-1 text-muted-foreground">
              {isStandalone
                ? t.pwa.alreadyInstalledHint
                : canInstall
                  ? t.pwa.installReadyHint
                  : isIosSafari
                    ? t.pwa.iosInstallHint
                    : t.pwa.genericInstallHint}
            </p>
            {canInstall ? (
              <div className="mt-3">
                <Button size="sm" onClick={() => void handleInstall()}>
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.pwa.installBtn}
                </Button>
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-border/60 bg-muted/25 p-3.5 text-xs">
            <p className="font-semibold text-foreground">{t.pwa.offlineCacheTitle}</p>
            <p className="mt-1 text-muted-foreground tabular-nums">
              {t.pwa.offlineCacheSummary
                .replace('{count}', String(offlineCacheStats.entryCount))
                .replace('{size}', formatKb(offlineCacheStats.bytesApprox))}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={offlineCacheStats.entryCount === 0}
                onClick={handleClearCache}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t.pwa.clearCacheBtn}
              </Button>
              {updateAvailable ? (
                <Button size="sm" onClick={applyUpdate}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.pwa.reloadBtn}
                </Button>
              ) : swSupported ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={checkingUpdate || !isOnline}
                  onClick={() => void handleCheckUpdate()}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  {checkingUpdate ? t.common.loading : t.pwa.checkUpdatesBtn}
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
