import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Languages, LogOut, Monitor, Moon, Sun } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/features/auth/useAuth'
import { useLanguage } from '@/features/preferences/useLanguage'
import { useTheme, type ThemeMode } from '@/features/preferences/useTheme'
import { ProactiveNotificationsCard } from '@/features/notifications/ProactiveNotificationsCard'
import { PwaSettingsCard } from '@/features/pwa/PwaSettingsCard'
import {
  profileSettingsSchema,
  type ProfileSettingsInput,
  type ProfileSettingsValues,
} from '@/features/settings/api'
import { useUpdateUserProfile, useUserProfile } from '@/features/settings/hooks'
import { PlanUsageCard } from '@/features/settings/PlanUsageCard'
import { getErrorMessage } from '@/lib/errors'

export function SettingsPage() {
  const { user, signOut, isConfigured } = useAuth()
  const { theme, setTheme } = useTheme()
  const { language, setLanguage, t } = useLanguage()
  const { data: profile, isLoading, error } = useUserProfile()
  const updateProfile = useUpdateUserProfile()

  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'unsupported',
  )

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ProfileSettingsInput, unknown, ProfileSettingsValues>({
    resolver: zodResolver(profileSettingsSchema),
    defaultValues: {
      defaultCurrency: 'USD',
      defaultDueSoonKm: '500',
      defaultDueSoonDays: '14',
      remindersEnabled: true,
      browserNotificationsEnabled: false,
    },
  })

  useEffect(() => {
    if (profile) {
      reset({
        defaultCurrency: profile.defaultCurrency,
        defaultDueSoonKm: String(profile.defaultDueSoonKm),
        defaultDueSoonDays: String(profile.defaultDueSoonDays),
        remindersEnabled: profile.remindersEnabled,
        browserNotificationsEnabled: profile.browserNotificationsEnabled,
      })
    }
  }, [profile, reset])

  const handleBrowserNotifChange = async (checked: boolean) => {
    if (!checked) {
      setValue('browserNotificationsEnabled', false)
      return
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported')
      setValue('browserNotificationsEnabled', false)
      return
    }
    const result = await window.Notification.requestPermission()
    setNotifPermission(result)
    setValue('browserNotificationsEnabled', result === 'granted')
  }

  const onSubmit = async (values: ProfileSettingsValues) => {
    setSaveMessage(null)
    setSaveError(null)
    try {
      await updateProfile.mutateAsync(values)
      setSaveMessage(t.settings.preferencesSaved)
    } catch (err) {
      setSaveError(getErrorMessage(err, 'Unable to save preferences.'))
    }
  }

  const themeOptions: ReadonlyArray<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
    { value: 'light', label: t.settings.themeLight, icon: Sun },
    { value: 'dark', label: t.settings.themeDark, icon: Moon },
    { value: 'system', label: t.settings.themeSystem, icon: Monitor },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title={t.settings.title} description={t.settings.desc} />

      <Card>
        <CardHeader>
          <CardTitle>{t.settings.appearanceTitle}</CardTitle>
          <CardDescription>{t.settings.appearanceDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <Label>{t.settings.themeLabel}</Label>
            <div className="flex flex-wrap gap-2">
              {themeOptions.map(({ value, label, icon: Icon }) => (
                <Button
                  key={value}
                  variant={theme === value ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setTheme(value)}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {label}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t.settings.languageLabel}</Label>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={language === 'en' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setLanguage('en')}
              >
                <Languages className="h-4 w-4" aria-hidden="true" />
                {t.settings.languageEn}
              </Button>
              <Button
                variant={language === 'id' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setLanguage('id')}
              >
                <Languages className="h-4 w-4" aria-hidden="true" />
                {t.settings.languageId}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t.settings.accountTitle}</CardTitle>
            <CardDescription>{t.settings.accountDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{t.settings.emailLabel}</span>
              <span className="font-medium text-foreground">{user?.email ?? '—'}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{t.settings.supabaseLabel}</span>
              <Badge variant={isConfigured ? 'ok' : 'unknown'}>
                {isConfigured ? t.settings.connected : t.settings.notConfigured}
              </Badge>
            </div>
            <div className="pt-2">
              <Button variant="outline" onClick={() => void signOut()}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {t.common.signOut}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t.settings.regionalTitle}</CardTitle>
            <CardDescription>{t.settings.regionalDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            {error ? (
              <Alert variant="destructive" className="mb-4">
                {getErrorMessage(error, 'Unable to load settings.')}
              </Alert>
            ) : null}
            {saveError ? (
              <Alert variant="destructive" className="mb-4">
                {saveError}
              </Alert>
            ) : null}
            {saveMessage ? (
              <Alert variant="success" className="mb-4">
                {saveMessage}
              </Alert>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="settings-currency">{t.settings.currencyLabel}</Label>
                <Input
                  id="settings-currency"
                  placeholder="USD, IDR, EUR"
                  disabled={isLoading || isSubmitting}
                  {...register('defaultCurrency')}
                />
                {errors.defaultCurrency ? (
                  <p className="text-xs text-destructive">{errors.defaultCurrency.message}</p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-due-km">{t.settings.dueKmLabel}</Label>
                  <Input
                    id="settings-due-km"
                    inputMode="numeric"
                    disabled={isLoading || isSubmitting}
                    {...register('defaultDueSoonKm')}
                  />
                  {errors.defaultDueSoonKm ? (
                    <p className="text-xs text-destructive">{errors.defaultDueSoonKm.message}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-due-days">{t.settings.dueDaysLabel}</Label>
                  <Input
                    id="settings-due-days"
                    inputMode="numeric"
                    disabled={isLoading || isSubmitting}
                    {...register('defaultDueSoonDays')}
                  />
                  {errors.defaultDueSoonDays ? (
                    <p className="text-xs text-destructive">{errors.defaultDueSoonDays.message}</p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-xs font-medium text-foreground">{t.settings.remindersTitle}</p>
                <p className="text-xs text-muted-foreground">{t.settings.remindersDesc}</p>
                <label className="flex items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-input"
                    disabled={isLoading || isSubmitting}
                    {...register('remindersEnabled')}
                  />
                  <span>{t.settings.enableInAppReminders}</span>
                </label>

                <label className="flex items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-input"
                    disabled={isLoading || isSubmitting || notifPermission === 'unsupported'}
                    {...register('browserNotificationsEnabled', {
                      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
                        void handleBrowserNotifChange(event.target.checked)
                      },
                    })}
                  />
                  <span>{t.settings.enableBrowserNotifications}</span>
                </label>
                {notifPermission === 'unsupported' ? (
                  <p className="text-xs text-muted-foreground">
                    {t.settings.browserNotifUnsupported}
                  </p>
                ) : notifPermission === 'denied' ? (
                  <p className="text-xs text-destructive">{t.settings.browserNotifDenied}</p>
                ) : notifPermission === 'granted' ? (
                  <p className="text-xs text-muted-foreground">
                    {t.settings.browserNotifGranted}
                  </p>
                ) : null}
              </div>

              <Button type="submit" disabled={isLoading || isSubmitting}>
                {isSubmitting ? t.common.saving : t.settings.savePreferences}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <ProactiveNotificationsCard />

      <PlanUsageCard planTier={profile?.planTier ?? 'free'} />

      <PwaSettingsCard />
    </div>
  )
}
