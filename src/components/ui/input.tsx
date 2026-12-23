import type { InputHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, type = 'text', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        'flex h-10 w-full rounded-[14px] border-0 bg-[var(--cb-glass-2)] px-3.5 py-1.5 text-sm text-[var(--cb-text)] shadow-[inset_0_0_0_1px_var(--cb-line-2)] transition-[box-shadow,background-color] duration-150 file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-[var(--cb-faint)] hover:bg-[var(--cb-glass-3)] focus-visible:bg-[var(--cb-glass-3)] focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_1.5px_var(--cb-text)] disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}
