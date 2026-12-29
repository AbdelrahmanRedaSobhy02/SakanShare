import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  startIcon?: ReactNode;
  endAddon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, label, error, hint, startIcon, endAddon, id, ...props },
  ref
) {
  const inputId = id ?? props.name;
  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
          {label}
          {props.required && <span className="text-red-500 ms-1">*</span>}
        </label>
      )}
      <div className="relative flex items-center">
        {startIcon && (
          <span className="pointer-events-none absolute start-3 text-slate-400">{startIcon}</span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          className={cn(
            'w-full h-11 rounded-xl border bg-white px-3.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400',
            'transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600',
            'disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed',
            error ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20' : 'border-slate-200',
            startIcon && 'ps-10',
            endAddon && 'pe-14',
            className
          )}
          {...props}
        />
        {endAddon && (
          <span className="absolute end-3 text-xs font-medium text-slate-500">{endAddon}</span>
        )}
      </div>
      {error ? (
        <p className="text-xs font-medium text-red-600">{error}</p>
      ) : (
        hint && <p className="text-xs text-slate-500">{hint}</p>
      )}
    </div>
  );
});
