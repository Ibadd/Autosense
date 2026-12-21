import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { BellRing, Mail, Send, Smartphone } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/features/auth/useAuth'
import {
  deletePushSubscriptionByEndpoint,
  savePushSubscription,
  type TestNotificationResponse,
} from '@/features/notifications/api'
import {
  notificationKeys,
  useNotificationChannelStatus,
  useNotificationPreferences,
  usePushSubscriptionCount,
  useSendTestNotification,
  useUpdateNotificationPreferences,
} from '@/features/notifications/hooks'
import { useLanguage } from '@/features/preferences/useLanguage'
import { env } from '@/lib/env'
import { getErrorMessage } from '@/lib/errors'
import {
  getBrowserPushSupport,
  unsubscribeLocalPush,
  urlBase64ToUint8Array,
} from '@/lib/notifications/engine'

export function ProactiveNotificationsCard() {
  const { user, isConfigured } = useAuth()
  const { language, t } = useLanguage()
  const queryClient = useQueryClient()

  const { data: prefs, isLoading } = useNotificationPreferences()
  const { data: subCount = 0 } = usePushSubscriptionCount()
  const { data: channelStatus } = useNotificationChannelStatus()
  const updatePrefs = useUpdateNotificationPreferences()
  const sendTest = useSendTestNotification()

  const pushSupport = useMemo(() => getBrowserPushSupport(), [])

  const [webPushDraft, setWebPushDraft] = useState<boolean | null>(null)
  const [emailDraft, setEmailDraft] = useState<boolean | null>(null)
  const [notifyH7Draft, setNotifyH7Draft] = useState<boolean | null>(null)
  const [notifyH1Draft, setNotifyH1Draft] = useState<boolean | null>(null)
  const [notifyKmDraft, setNotifyKmDraft] = useState<string | null>(null)

  const [pushBusy, setPushBusy] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<TestNotificationResponse | null>(null)

  const webPushEnabled = webPushDraft ?? prefs?.webPushEnabled ?? false
  const emailEnabled = emailDraft ?? prefs?.emailEnabled ?? false
  const notifyH7 = notifyH7Draft ?? (prefs ? prefs.notifyDaysBefore.includes(7) : true)
  const notifyH1 = notifyH1Draft ?? (prefs ? prefs.notifyDaysBefore.includes(1) : true)
  const notifyKmBefore = notifyKmDraft ?? String(prefs?.notifyKmBefore ?? 500)

  const effectiveVapidPublicKey = env.vapidPublicKey ?? channelStatus?.vapidPublicKey ?? null
  const brevoConfigured = channelStatus?.brevoConfigured ?? false

  const buildDaysArray = () => {
    const days: number[] = []
    if (notifyH7) days.push(7)
    if (notifyH1) days.push(1)
    return days
  }

  const parsedKm = () => {
    const num = Number(notifyKmBefore.trim())
    if (!Number.isInteger(num) || num < 0 || num > 50_000) return 500
    return num
  }

  const handleToggleWebPush = async (nextChecked: boolean) => {
    if (!user) return
    setErrorMessage(null)
    setStatusMessage(null)

    if (!nextChecked) {
      setPushBusy(true)
      try {
        const endpoint = await unsubscribeLocalPush()
        if (endpoint) {
          await deletePushSubscriptionByEndpoint(user.id, endpoint)
        }
        await updatePrefs.mutateAsync({
          webPushEnabled: false,
          emailEnabled,
          notifyDaysBefore: buildDaysArray(),
          notifyKmBefore: parsedKm(),
          preferredLanguage: language,
        })
        setWebPushDraft(false)
        await queryClient.invalidateQueries({ queryKey: notificationKeys.subCount(user.id) })
        setStatusMessage(t.settings.proactive.pushDisabledSuccess)
      } catch (err) {
        setErrorMessage(getErrorMessage(err, t.settings.proactive.pushError))
      } finally {
        setPushBusy(false)
      }
      return
    }

    if (!pushSupport.supported) {
      setErrorMessage(
        pushSupport.needsIosHomeScreen
          ? t.settings.proactive.iosHomeScreenHint
          : t.settings.proactive.pushUnsupported,
      )
      return
    }

    if (!effectiveVapidPublicKey) {
      setErrorMessage(t.settings.proactive.vapidMissing)
      return
    }

    // Request permission directly inside user click handler (Safari/iOS gesture rule)
    setPushBusy(true)
    try {
      const permission = await window.Notification.requestPermission()
      if (permission !== 'granted') {
        setErrorMessage(t.settings.proactive.pushPermissionDenied)
        setWebPushDraft(false)
        return
      }

      let registration = await navigator.serviceWorker.getRegistration('/')
      if (!registration) {
        registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
      }
      await navigator.serviceWorker.ready

      let subscription = await registration.pushManager.getSubscription()
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(effectiveVapidPublicKey),
        })
      }

      const json = subscription.toJSON()
      const p256dh = json.keys?.p256dh
      const auth = json.keys?.auth
      if (!json.endpoint || !p256dh || !auth) {
        throw new Error(t.settings.proactive.pushError)
      }

      await savePushSubscription(
        user.id,
        { endpoint: json.endpoint, p256dh, auth },
        navigator.userAgent ?? null,
      )
      await updatePrefs.mutateAsync({
        webPushEnabled: true,
        emailEnabled,
        notifyDaysBefore: buildDaysArray(),
        notifyKmBefore: parsedKm(),
        preferredLanguage: language,
      })
      setWebPushDraft(true)
      await queryClient.invalidateQueries({ queryKey: notificationKeys.subCount(user.id) })
      setStatusMessage(t.settings.proactive.pushEnabledSuccess)
    } catch (err) {
      setErrorMessage(getErrorMessage(err, t.settings.proactive.pushError))
      setWebPushDraft(false)
    } finally {
      setPushBusy(false)
    }
  }

  const handleSaveRules = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!user) return
    setErrorMessage(null)
    setStatusMessage(null)

    const kmNum = Number(notifyKmBefore.trim())
    if (!Number.isInteger(kmNum) || kmNum < 0 || kmNum > 50_000) {
      setErrorMessage(t.settings.proactive.invalidKmError)
      return
    }

    try {
      await updatePrefs.mutateAsync({
        webPushEnabled,
        emailEnabled,
        notifyDaysBefore: buildDaysArray(),
        notifyKmBefore: kmNum,
        preferredLanguage: language,
      })
      setStatusMessage(t.settings.proactive.savedSuccess)
    } catch (err) {
      setErrorMessage(getErrorMessage(err, t.settings.proactive.saveError))
    }
  }

  const handleSendTest = async (channel: 'web_push' | 'email' | 'both') => {
    setErrorMessage(null)
    setStatusMessage(null)
    setTestResult(null)
    try {
      const res = await sendTest.mutateAsync({ channel, language })
      setTestResult(res)
    } catch (err) {
      setErrorMessage(getErrorMessage(err, t.settings.proactive.testError))
    }
  }

  const disabled = !isConfigured || !user || isLoading

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <BellRing className="h-5 w-5 text-primary" aria-hidden="true" />
              {t.settings.proactive.title}
            </CardTitle>
            <CardDescription>{t.settings.proactive.desc}</CardDescription>
          </div>
          <Badge variant="outline" className="tabular-nums">08:00 WIB</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {errorMessage ? (
          <Alert variant="destructive" role="alert">
            {errorMessage}
          </Alert>
        ) : null}
        {statusMessage ? (
          <Alert variant="success" role="status">
            {statusMessage}
          </Alert>
        ) : null}

        {/* Channel toggles */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* Web Push Channel */}
          <div className="space-y-3 rounded-xl border border-border/60 bg-muted/25 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span className="text-sm font-medium text-foreground">
                    {t.settings.proactive.webPushTitle}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{t.settings.proactive.webPushDesc}</p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={t.settings.proactive.webPushTitle}
                  className="h-4 w-4 rounded border-input"
                  checked={webPushEnabled}
                  disabled={disabled || pushBusy || !pushSupport.supported}
                  onChange={(e) => void handleToggleWebPush(e.target.checked)}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant={webPushEnabled && subCount > 0 ? 'ok' : 'unknown'}>
                {subCount > 0
                  ? t.settings.proactive.devicesSubscribed.replace('{count}', String(subCount))
                  : t.settings.proactive.noDevicesSubscribed}
              </Badge>
            </div>

            {pushSupport.needsIosHomeScreen ? (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                {t.settings.proactive.iosHomeScreenHint}
              </p>
            ) : !pushSupport.supported ? (
              <p className="text-xs text-muted-foreground">
                {t.settings.proactive.pushUnsupported}
              </p>
            ) : pushSupport.permission === 'denied' ? (
              <p className="text-xs text-destructive">
                {t.settings.proactive.pushPermissionDenied}
              </p>
            ) : null}
          </div>

          {/* Email Channel */}
          <div className="space-y-3 rounded-xl border border-border/60 bg-muted/25 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span className="text-sm font-medium text-foreground">
                    {t.settings.proactive.emailTitle}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t.settings.proactive.emailDesc.replace('{email}', user?.email ?? '—')}
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={t.settings.proactive.emailTitle}
                  className="h-4 w-4 rounded border-input"
                  checked={emailEnabled}
                  disabled={disabled || updatePrefs.isPending}
                  onChange={(e) => setEmailDraft(e.target.checked)}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant={brevoConfigured ? 'ok' : 'unknown'}>
                {brevoConfigured
                  ? t.settings.proactive.brevoReady
                  : t.settings.proactive.brevoNotConfiguredBadge}
              </Badge>
            </div>

            {!brevoConfigured ? (
              <p className="text-xs text-muted-foreground">
                {t.settings.proactive.brevoNotConfiguredHint}
              </p>
            ) : null}
          </div>
        </div>

        {/* Trigger rules form */}
        <form onSubmit={(e) => void handleSaveRules(e)} className="space-y-4 border-t border-border pt-4">
          <div className="space-y-2">
            <Label>{t.settings.proactive.triggersTitle}</Label>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-input"
                  checked={notifyH7}
                  disabled={disabled || updatePrefs.isPending}
                  onChange={(e) => setNotifyH7Draft(e.target.checked)}
                />
                <span>{t.settings.proactive.triggerH7}</span>
              </label>
              <label className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-input"
                  checked={notifyH1}
                  disabled={disabled || updatePrefs.isPending}
                  onChange={(e) => setNotifyH1Draft(e.target.checked)}
                />
                <span>{t.settings.proactive.triggerH1}</span>
              </label>
            </div>
          </div>

          <div className="max-w-xs space-y-1.5">
            <Label htmlFor="proactive-km-threshold">{t.settings.proactive.triggerKmLabel}</Label>
            <Input
              id="proactive-km-threshold"
              inputMode="numeric"
              className="tabular-nums"
              value={notifyKmBefore}
              disabled={disabled || updatePrefs.isPending}
              onChange={(e) => setNotifyKmDraft(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button type="submit" disabled={disabled || updatePrefs.isPending}>
              {updatePrefs.isPending ? t.common.saving : t.settings.proactive.saveBtn}
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={disabled || sendTest.isPending}
              onClick={() => void handleSendTest('both')}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {sendTest.isPending ? t.settings.proactive.sendingTestBtn : t.settings.proactive.sendTestBtn}
            </Button>
          </div>
        </form>

        {/* Test feedback */}
        {testResult ? (
          <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3 text-xs" role="status">
            <p className="font-medium text-foreground">{t.settings.proactive.testResultTitle}</p>
            <div className="space-y-1 text-muted-foreground">
              <p>
                <strong className="text-foreground">Web Push:</strong> {testResult.webPush.message}
              </p>
              <p>
                <strong className="text-foreground">Email:</strong> {testResult.email.message}
              </p>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
