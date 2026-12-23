import type { SelectHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'flex h-10 w-full rounded-[14px] border-0 bg-[var(--cb-glass-2)] px-3.5 py-1.5 text-sm text-[var(--cb-text)] shadow-[inset_0_0_0_1px_var(--cb-line-2)] transition-[box-shadow,background-color] duration-150 hover:bg-[var(--cb-glass-3)] focus-visible:bg-[var(--cb-glass-3)] focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_1.5px_var(--cb-text)] disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}
