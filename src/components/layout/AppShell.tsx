import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Building2,
  ChevronDown,
  Home,
  LogOut,
  Plus,
  Receipt,
  Scale,
  UserCircle,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { ar } from '@/i18n/ar';
import { cn } from '@/lib/cn';
import { useAuth } from '@/context/AuthContext';
import { useActiveGroup } from '@/context/GroupContext';
import { Avatar, Button } from '@/components/ui';
import { SetupBanner } from './SetupBanner';
import { OfflineBanner } from '@/components/pwa/OfflineBanner';
import { InstallPrompt } from '@/components/pwa/InstallPrompt';
import { CreateJoinGroupModal } from '@/components/groups/CreateJoinGroupModal';

interface AppShellProps {
  children: ReactNode;
  pendingCount?: number;
  onQuickAddExpense?: () => void;
}

export function AppShell({ children, pendingCount = 0, onQuickAddExpense }: AppShellProps) {
  const { profile, user, signOut, isConfigured } = useAuth();
  const { groups, activeGroup, setActiveGroupId } = useActiveGroup();
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const navigate = useNavigate();

  const displayName = profile?.full_name ?? user?.email?.split('@')[0] ?? 'المستخدم';

  const navItems = [
    { to: '/', label: ar.nav.dashboard, icon: Home, end: true },
    { to: '/expenses', label: ar.nav.expenses, icon: Receipt },
    { to: '/balances', label: ar.nav.balances, icon: Scale },
    {
      to: '/settlements',
      label: ar.nav.settlements,
      icon: ArrowLeftRight,
      badge: pendingCount,
    },
    { to: '/groups', label: ar.nav.groups, icon: Users },
    { to: '/profile', label: ar.nav.profile, icon: UserCircle },
  ];

  const mobileTabs = [
    { to: '/', label: ar.nav.dashboard, icon: Home, end: true },
    { to: '/expenses', label: ar.nav.expenses, icon: Receipt },
    { to: '/balances', label: ar.nav.balances, icon: Scale },
    {
      to: '/settlements',
      label: ar.nav.settlements,
      icon: ArrowLeftRight,
      badge: pendingCount,
    },
  ];

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/login');
    } catch {
      toast.error('تعذّر تسجيل الخروج');
    }
  };

  return (
    <div className="min-h-screen flex bg-surface-canvas">
      {/* Desktop RTL Sidebar (appears on right side in RTL) */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 md:start-0 bg-white border-e border-surface-border z-30">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-100">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-700 text-white shadow-sm">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-slate-900 leading-tight">{ar.appName}</h1>
            <p className="text-xs text-slate-500 truncate">{ar.appSubtitle}</p>
          </div>
        </div>

        {/* Active group selector */}
        <div className="px-4 pt-4 pb-2 relative">
          <button
            type="button"
            onClick={() => setSwitcherOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2.5 text-start hover:bg-slate-100 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">السكن النشط</p>
              <p className="text-sm font-semibold text-slate-900 truncate">
                {activeGroup?.name ?? 'لا توجد مجموعة'}
              </p>
            </div>
            <ChevronDown
              className={cn(
                'h-4 w-4 text-slate-400 shrink-0 transition-transform',
                switcherOpen && 'rotate-180'
              )}
            />
          </button>

          {switcherOpen && (
            <div className="absolute start-4 end-4 top-full mt-1 rounded-xl border border-slate-200 bg-white shadow-elevated z-40 overflow-hidden">
              <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
                {groups.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setActiveGroupId(g.id);
                      setSwitcherOpen(false);
                    }}
                    className={cn(
                      'w-full text-start px-3 py-2 rounded-lg text-sm transition-colors flex items-center justify-between',
                      g.id === activeGroup?.id
                        ? 'bg-brand-50 text-brand-800 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    )}
                  >
                    <span className="truncate">{g.name}</span>
                  </button>
                ))}
                {groups.length === 0 && (
                  <p className="px-3 py-2 text-xs text-slate-500">لا توجد مجموعات بعد</p>
                )}
              </div>
              <div className="border-t border-slate-100 p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSwitcherOpen(false);
                    setGroupModalOpen(true);
                  }}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-brand-700 hover:bg-brand-50 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  إنشاء أو انضمام لمجموعة
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Navigation links */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          {navItems.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand-50 text-brand-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                )
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4.5 w-4.5 shrink-0" />
                {label}
              </span>
              {badge !== undefined && badge > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white ltr-num">
                  {badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Quick add expense button */}
        {activeGroup && onQuickAddExpense && (
          <div className="px-4 pb-3">
            <Button
              className="w-full"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={onQuickAddExpense}
            >
              {ar.nav.addExpense}
            </Button>
          </div>
        )}

        {/* User footer */}
        <div className="border-t border-slate-100 p-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar name={displayName} src={profile?.avatar_url} size="sm" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">{displayName}</p>
              <p className="text-xs text-slate-500 truncate ltr-num">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            title="تسجيل الخروج"
            aria-label="تسجيل الخروج"
            className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 md:ps-64 lg:ps-72">
        {/* Mobile header */}
        <header className="md:hidden sticky top-0 z-20 pt-safe bg-white/95 backdrop-blur border-b border-surface-border">
          <div className="flex items-center justify-between gap-3 px-4 h-14">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700 text-white shrink-0">
                <Building2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {activeGroup?.name ?? ar.appName}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <NavLink
                to="/groups"
                aria-label={ar.nav.groups}
                className={({ isActive }) =>
                  cn(
                    'flex h-10 w-10 items-center justify-center rounded-xl transition-colors',
                    isActive
                      ? 'bg-brand-50 text-brand-700'
                      : 'text-slate-600 hover:bg-slate-100'
                  )
                }
              >
                <Users className="h-5 w-5" />
              </NavLink>
              <NavLink
                to="/profile"
                aria-label={ar.nav.profile}
                className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-slate-100"
              >
                <Avatar name={displayName} src={profile?.avatar_url} size="sm" />
              </NavLink>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-4 md:px-7 md:py-7 pb-nav-safe md:pb-10 max-w-6xl w-full mx-auto overflow-x-hidden">
          <OfflineBanner />
          <InstallPrompt />
          {!isConfigured && <SetupBanner />}
          {children}
        </main>

        {/* Mobile bottom navigation bar */}
        <nav
          aria-label="التنقل الرئيسي"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 pb-safe bg-white/95 backdrop-blur border-t border-surface-border"
        >
          <div className="px-1 h-16 grid grid-cols-5 items-center">
          {mobileTabs.slice(0, 2).map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center justify-center gap-1 min-h-[48px] py-1 rounded-xl text-[11px] font-medium transition-colors',
                  isActive ? 'text-brand-700 font-semibold' : 'text-slate-500'
                )
              }
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-full">{label}</span>
            </NavLink>
          ))}

          {/* Center FAB button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => {
                if (activeGroup && onQuickAddExpense) {
                  onQuickAddExpense();
                } else {
                  setGroupModalOpen(true);
                }
              }}
              aria-label={ar.nav.addExpense}
              className="flex h-12 w-12 -mt-5 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-elevated hover:bg-brand-800 active:scale-95 transition-all"
            >
              <Plus className="h-6 w-6" />
            </button>
          </div>

          {mobileTabs.slice(2, 4).map(({ to, label, icon: Icon, badge }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'relative flex flex-col items-center justify-center gap-1 min-h-[48px] py-1 rounded-xl text-[11px] font-medium transition-colors',
                  isActive ? 'text-brand-700 font-semibold' : 'text-slate-500'
                )
              }
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {badge !== undefined && badge > 0 && (
                  <span className="absolute -top-1.5 -end-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white ltr-num">
                    {badge}
                  </span>
                )}
              </div>
              <span className="truncate max-w-full">{label}</span>
            </NavLink>
          ))}
          </div>
        </nav>
      </div>

      <CreateJoinGroupModal open={groupModalOpen} onClose={() => setGroupModalOpen(false)} />
    </div>
  );
}
