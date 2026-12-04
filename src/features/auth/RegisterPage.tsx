import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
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

const registerSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  })

type RegisterFormValues = z.infer<typeof registerSchema>

export function RegisterPage() {
  const { user, signUp, isConfigured } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  })

  if (user) {
    return <Navigate to="/dashboard" replace />
  }

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null)
    setConfirmationMessage(null)
    try {
      const result = await signUp(values.email, values.password)
      if (result.needsEmailConfirmation) {
        setConfirmationMessage(t.auth.accountCreatedConfirm)
      } else {
        navigate('/dashboard', { replace: true })
      }
    } catch (err) {
      setServerError(getErrorMessage(err, 'Unable to create account. Please try again.'))
    }
  }

  return (
    <AuthLayout title={t.auth.registerTitle} description={t.auth.registerDesc}>
      {serverError ? <Alert variant="destructive">{serverError}</Alert> : null}
      {confirmationMessage ? <Alert variant="success">{confirmationMessage}</Alert> : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="register-email">{t.auth.email}</Label>
          <Input
            id="register-email"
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

        <div className="space-y-1.5">
          <Label htmlFor="register-password">{t.auth.password}</Label>
          <Input
            id="register-password"
            type="password"
            autoComplete="new-password"
            disabled={!isConfigured || isSubmitting}
            {...register('password')}
          />
          {errors.password ? (
            <p className="text-xs text-destructive">{errors.password.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="register-confirm-password">{t.auth.confirmPassword}</Label>
          <Input
            id="register-confirm-password"
            type="password"
            autoComplete="new-password"
            disabled={!isConfigured || isSubmitting}
            {...register('confirmPassword')}
          />
          {errors.confirmPassword ? (
            <p className="text-xs text-destructive">{errors.confirmPassword.message}</p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={!isConfigured || isSubmitting}>
          {isSubmitting ? t.auth.creatingAccount : t.auth.createAccount}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {t.auth.haveAccount}{' '}
        <Link to="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          {t.auth.signIn}
        </Link>
      </p>
    </AuthLayout>
  )
}
