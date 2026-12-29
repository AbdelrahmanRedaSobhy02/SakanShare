import {
  Droplets,
  Flame,
  Home,
  MoreHorizontal,
  ShoppingBasket,
  Sparkles,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';
import type { ExpenseCategory } from '@/i18n/ar';
import { cn } from '@/lib/cn';

const meta: Record<
  ExpenseCategory,
  { icon: typeof Home; bg: string; fg: string }
> = {
  rent: { icon: Home, bg: 'bg-indigo-50', fg: 'text-indigo-700' },
  electricity: { icon: Zap, bg: 'bg-amber-50', fg: 'text-amber-700' },
  water: { icon: Droplets, bg: 'bg-sky-50', fg: 'text-sky-700' },
  gas: { icon: Flame, bg: 'bg-orange-50', fg: 'text-orange-700' },
  internet: { icon: Wifi, bg: 'bg-cyan-50', fg: 'text-cyan-700' },
  groceries: { icon: ShoppingBasket, bg: 'bg-emerald-50', fg: 'text-emerald-700' },
  cleaning: { icon: Sparkles, bg: 'bg-teal-50', fg: 'text-teal-700' },
  maintenance: { icon: Wrench, bg: 'bg-slate-100', fg: 'text-slate-700' },
  other: { icon: MoreHorizontal, bg: 'bg-violet-50', fg: 'text-violet-700' },
};

export function CategoryIcon({
  category,
  size = 'md',
  className,
}: {
  category: ExpenseCategory;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const { icon: Icon, bg, fg } = meta[category] ?? meta.other;
  const sizeClass =
    size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-12 w-12 rounded-2xl' : 'h-10 w-10 rounded-xl';
  const iconClass = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';

  return (
    <div className={cn('flex items-center justify-center shrink-0', sizeClass, bg, fg, className)}>
      <Icon className={iconClass} />
    </div>
  );
}
