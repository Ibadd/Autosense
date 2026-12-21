import type { HTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-tight transition-colors duration-150',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        outline: 'border-border/80 bg-background/60 text-foreground',
        ok: 'border-status-ok-foreground/15 bg-status-ok text-status-ok-foreground',
        soon: 'border-status-soon-foreground/15 bg-status-soon text-status-soon-foreground',
        due: 'border-status-due-foreground/15 bg-status-due text-status-due-foreground',
        overdue: 'border-status-overdue-foreground/15 bg-status-overdue text-status-overdue-foreground',
        unknown: 'border-status-unknown-foreground/15 bg-status-unknown text-status-unknown-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
