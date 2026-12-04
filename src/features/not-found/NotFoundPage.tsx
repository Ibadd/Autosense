import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/features/preferences/useLanguage'

export function NotFoundPage() {
  const { t } = useLanguage()

  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <p className="text-sm font-medium text-muted-foreground">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
        {t.common.pageNotFound}
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{t.common.pageNotFoundDesc}</p>
      <Link to="/dashboard" className="mt-6">
        <Button>{t.common.backToDashboard}</Button>
      </Link>
    </div>
  )
}
