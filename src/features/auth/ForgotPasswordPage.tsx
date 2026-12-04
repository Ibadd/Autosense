import { useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AuthLayout } from '@/features/auth/AuthLayout'
import { useAuth } from '@/features/auth/useAuth'
import { useLanguage } from '@/features/preferences/useLanguage'
import { getErrorMessage } from '@/lib/errors'

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
})

type ForgotFormValues = z.infer<typeof forgotSchema>

export function ForgotPasswordPage() {
  const { resetPassword, isConfigured } = useAuth()
  const { t } = useLanguage()
  const [serverError, setServerError] = useState<string | null>(null)
  const [sentMessage, setSentMessage] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotSchema),
  })

  const onSubmit = async (values: ForgotFormValues) => {
    setServerError(null)
    setSentMessage(null)
    try {
      await resetPassword(values.email)
      setSentMessage(t.auth.resetSent)
    } catch (err) {
      setServerError(getErrorMessage(err, 'Unable to send reset link.'))
    }
  }

  return (
    <AuthLayout title={t.auth.resetTitle} description={t.auth.resetDesc}>
      {serverError ? <Alert variant="destructive">{serverError}</Alert> : null}
      {sentMessage ? <Alert variant="success">{sentMessage}</Alert> : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="forgot-email">{t.auth.email}</Label>
          <Input
            id="forgot-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            disabled={!isConfigured || isSubmitting}
            {...register('email')}
          />
          {errors.email ? (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={!isConfigured || isSubmitting}>
          {isSubmitting ? t.auth.sendingLink : t.auth.sendResetLink}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {t.auth.rememberedIt}{' '}
        <Link to="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          {t.auth.backToSignIn}
        </Link>
      </p>
    </AuthLayout>
  )
}
