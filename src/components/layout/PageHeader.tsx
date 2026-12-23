import type { ReactNode } from 'react'
import { RiseTitle } from '@/components/corbel/CorbelPrimitives'

interface PageHeaderProps {
  title: string
  description: string
  actions?: ReactNode
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-3.5 sm:mb-7 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <RiseTitle text={title} />
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {actions ? (
        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:justify-end">
          {actions}
        </div>
      ) : null}
    </div>
  )
}
