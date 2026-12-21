import type { HTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const alertVariants = cva('rounded-xl border px-4 py-3 text-sm leading-relaxed', {
  variants: {
    variant: {
      default: 'border-border/70 bg-card text-foreground',
      info: 'border-border/70 bg-muted/60 text-foreground',
      warning: 'border-status-soon-foreground/20 bg-status-soon text-status-soon-foreground',
      destructive:
        'border-status-overdue-foreground/20 bg-status-overdue text-status-overdue-foreground',
      success: 'border-status-ok-foreground/20 bg-status-ok text-status-ok-foreground',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
})

export interface AlertProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, ...props }: AlertProps) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
}
