import type { ComponentPropsWithRef, ReactNode } from 'react'
import { cx } from '../../lib/cx'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md'

const variants: Record<Variant, string> = {
  primary:
    'bg-alpine-700 text-white hover:bg-alpine-800 focus-visible:outline-alpine-700 dark:bg-alpine-600 dark:hover:bg-alpine-500',
  secondary:
    'border border-alpine-200 bg-white text-alpine-800 hover:bg-alpine-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800',
  ghost:
    'text-slate-600 hover:bg-alpine-50 hover:text-alpine-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white',
  danger:
    'border border-red-200 bg-white text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950',
}

const sizes: Record<Size, string> = {
  sm: 'px-2.5 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2 text-sm gap-2',
}

export interface ButtonLook {
  variant?: Variant
  size?: Size
  className?: string
}

/** The look of a button, also for a link that should look like one. */
export function buttonStyle({ variant = 'secondary', size = 'md', className }: ButtonLook): string {
  return cx(
    'inline-flex items-center justify-center rounded-lg font-medium transition',
    'focus-visible:outline-2 focus-visible:outline-offset-2',
    'disabled:cursor-not-allowed disabled:opacity-50',
    variants[variant],
    sizes[size],
    className,
  )
}

/** `ref` is a normal prop in React 19, so dialogs can move focus to a button. */
interface ButtonProps extends Omit<ComponentPropsWithRef<'button'>, 'className'>, ButtonLook {
  icon?: ReactNode
}

export function Button({
  variant,
  size,
  icon,
  children,
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={buttonStyle({ variant, size, className })} {...rest}>
      {icon}
      {children}
    </button>
  )
}
