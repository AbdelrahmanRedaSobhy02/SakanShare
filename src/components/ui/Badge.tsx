import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type BadgeVariant = 'neutral' | 'brand' | 'success' | 'danger' | 'warning' | 'info';

const badgeClasses: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200/80',
  brand: 'bg-brand-50 text-brand-800 ring-brand-200/80',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200/80',
  danger: 'bg-red-50 text-red-700 ring-red-200/80',
  warning: 'bg-amber-50 text-amber-800 ring-amber-200/80',
  info: 'bg-sky-50 text-sky-700 ring-sky-200/80',
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ className, variant = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap',
        badgeClasses[variant],
        className
      )}
      {...props}
    />
  );
}
