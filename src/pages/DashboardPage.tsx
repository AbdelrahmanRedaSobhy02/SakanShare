import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BellRing,
  KeyRound,
  Plus,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ar, type ExpenseCategory } from '@/i18n/ar';
import { useAuth } from '@/context/AuthContext';
import { useActiveGroup } from '@/context/GroupContext';
import { useGroupMembers } from '@/hooks/useGroups';
import { useExpenses } from '@/hooks/useExpenses';
import { useSettlements } from '@/hooks/useSettlements';
import { calculatePairwiseBalances, computeDashboardMetrics } from '@/lib/balances';
import { formatDateAr, formatEGP, fromPiasters, toPiasters } from '@/lib/money';
import { Avatar, Badge, Button, Card, CardHeader, CardTitle, EmptyState, PageSkeleton } from '@/components/ui';
import { CategoryIcon } from '@/components/expenses/CategoryIcon';
import { CreateJoinGroupModal } from '@/components/groups/CreateJoinGroupModal';
import { cn } from '@/lib/cn';

const CHART_COLORS = [
  '#0F766E',
  '#0284C7',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#E11D48',
  '#4F46E5',
  '#0891B2',
  '#64748B',
];

export function DashboardPage({ onAddExpense }: { onAddExpense?: () => void }) {
  const { user, profile } = useAuth();
  const { activeGroup, isLoading: groupsLoading } = useActiveGroup();
  const { data: members = [] } = useGroupMembers(activeGroup?.id ?? null);
  const { data: expenses = [], isLoading: expensesLoading } = useExpenses(activeGroup?.id ?? null);
  const { data: settlements = [], isLoading: settlementsLoading } = useSettlements(
    activeGroup?.id ?? null
  );

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupModalTab, setGroupModalTab] = useState<'create' | 'join'>('create');

  const balances = useMemo(() => {
    if (!user) return [];
    return calculatePairwiseBalances(
      user.id,
      expenses,
      settlements,
      members.map((m) => m.user_id)
    );
  }, [user, expenses, settlements, members]);

  const metrics = useMemo(() => {
    if (!user) return null;
    return computeDashboardMetrics(user.id, expenses, settlements, balances);
  }, [user, expenses, settlements, balances]);

  const peopleWhoOweMe = useMemo(
    () => balances.filter((b) => b.netPiasters > 0),
    [balances]
  );
  const peopleIOwe = useMemo(
    () => balances.filter((b) => b.netPiasters < 0),
    [balances]
  );

  const categoryData = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    for (const exp of expenses) {
      if (exp.deleted_at) continue;
      map.set(exp.category, (map.get(exp.category) ?? 0) + toPiasters(exp.amount));
    }
    return Array.from(map.entries())
      .map(([cat, piasters]) => ({
        name: ar.categories[cat],
        value: fromPiasters(piasters),
      }))
      .sort((a, b) => b.value - a.value);
  }, [expenses]);

  const monthlyData = useMemo(() => {
    const map = new Map<string, number>();
    for (const exp of expenses) {
      if (exp.deleted_at) continue;
      const monthKey = exp.expense_date.slice(0, 7); // YYYY-MM
      map.set(monthKey, (map.get(monthKey) ?? 0) + toPiasters(exp.amount));
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, piasters]) => {
        const d = new Date(`${month}-01T00:00:00`);
        const label = Number.isNaN(d.getTime())
          ? month
          : new Intl.DateTimeFormat('ar-EG-u-nu-latn', { month: 'short' }).format(d);
        return { month: label, total: fromPiasters(piasters) };
      });
  }, [expenses]);

  const getMember = (id: string) => members.find((m) => m.user_id === id);

  if (groupsLoading || (activeGroup && (expensesLoading || settlementsLoading))) {
    return <PageSkeleton />;
  }

  if (!activeGroup) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            أهلاً {profile?.full_name?.split(' ')[0] ?? ''} 👋
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            ابدأ بإنشاء مجموعة لسكنك أو الانضمام إلى مجموعة موجودة عبر رمز الدعوة.
          </p>
        </div>
        <EmptyState
          icon={<Users className="h-7 w-7" />}
          title="لا توجد مجموعة سكن نشطة"
          description="أنشئ مجموعة لشقتك وشارك الرمز مع زملائك لبدء تسجيل الفواتير وحساب المستحقات تلقائياً."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => {
                  setGroupModalTab('create');
                  setGroupModalOpen(true);
                }}
              >
                إنشاء مجموعة جديدة
              </Button>
              <Button
                variant="outline"
                leftIcon={<KeyRound className="h-4 w-4" />}
                onClick={() => {
                  setGroupModalTab('join');
                  setGroupModalOpen(true);
                }}
              >
                الانضمام برمز دعوة
              </Button>
            </div>
          }
        />
        <CreateJoinGroupModal
          open={groupModalOpen}
          onClose={() => setGroupModalOpen(false)}
          defaultTab={groupModalTab}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            أهلاً {profile?.full_name?.split(' ')[0] ?? ''} 👋
          </h1>
          <p className="text-sm text-slate-500">
            ملخص الحالة المالية لسكن <strong className="text-slate-700">{activeGroup.name}</strong>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/settlements">
            <Button variant="outline" size="sm" leftIcon={<ArrowLeftRight className="h-4 w-4" />}>
              تسجيل دفعة
            </Button>
          </Link>
          {onAddExpense && (
            <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={onAddExpense}>
              {ar.nav.addExpense}
            </Button>
          )}
        </div>
      </div>

      {/* Pending confirmation reminder */}
      {metrics && metrics.pendingConfirmationsForMe > 0 && (
        <Link to="/settlements" className="block">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-center justify-between gap-3 hover:bg-amber-100/60 transition-colors">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 shrink-0">
                <BellRing className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-amber-900">
                  لديك {metrics.pendingConfirmationsForMe} دفعة بانتظار تأكيدك
                </p>
                <p className="text-xs text-amber-800">
                  اضغط لمراجعة الدفعات وتأكيد استلامها لتحديث الأرصدة.
                </p>
              </div>
            </div>
            <Badge variant="warning">مراجعة الآن</Badge>
          </div>
        </Link>
      )}

      {/* 4 Main Financial KPI Cards */}
      {metrics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-medium text-slate-500">إجمالي مصروفات السكن</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <Receipt className="h-4 w-4" />
              </div>
            </div>
            <p className="text-lg sm:text-2xl font-bold text-slate-900 ltr-num truncate">
              {formatEGP(metrics.totalGroupExpensesPiasters, { fromPiasters: true })}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">{expenses.length} مصروف مسجّل</p>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-medium text-slate-500">إجمالي ما دفعته</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700 shrink-0">
                <Wallet className="h-4 w-4" />
              </div>
            </div>
            <p className="text-lg sm:text-2xl font-bold text-brand-800 ltr-num truncate">
              {formatEGP(metrics.totalPaidByMePiasters, { fromPiasters: true })}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              استهلاكك:{' '}
              <span className="ltr-num font-medium">
                {formatEGP(metrics.myOwnConsumptionPiasters, { fromPiasters: true })}
              </span>
            </p>
          </Card>

          <Card className="p-4 sm:p-5 border-emerald-200 bg-emerald-50/40">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-medium text-emerald-800">لك عند الآخرين</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 shrink-0">
                <ArrowDownLeft className="h-4 w-4" />
              </div>
            </div>
            <p className="text-lg sm:text-2xl font-bold text-emerald-700 ltr-num truncate">
              {formatEGP(metrics.owedToMePiasters, { fromPiasters: true })}
            </p>
            <p className="text-[11px] text-emerald-700/80 mt-1">
              من {peopleWhoOweMe.length} {peopleWhoOweMe.length === 1 ? 'شخص' : 'أشخاص'}
            </p>
          </Card>

          <Card className="p-4 sm:p-5 border-red-200 bg-red-50/40">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-medium text-red-800">عليك للآخرين</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-100 text-red-700 shrink-0">
                <ArrowUpRight className="h-4 w-4" />
              </div>
            </div>
            <p className="text-lg sm:text-2xl font-bold text-red-700 ltr-num truncate">
              {formatEGP(metrics.iOwePiasters, { fromPiasters: true })}
            </p>
            <p className="text-[11px] text-red-700/80 mt-1">
              لـ {peopleIOwe.length} {peopleIOwe.length === 1 ? 'شخص' : 'أشخاص'}
            </p>
          </Card>
        </div>
      )}

      {/* People who owe me & Individual balances */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle>أشخاص يدينون لك</CardTitle>
            <Link to="/balances" className="text-xs font-semibold text-brand-700 hover:underline">
              عرض كل الأرصدة
            </Link>
          </CardHeader>
          {peopleWhoOweMe.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              لا توجد مبالغ مستحقة لك عند أي عضو حالياً.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {peopleWhoOweMe.map((b) => {
                const member = getMember(b.otherUserId);
                const name = member?.profile?.full_name ?? 'عضو';
                return (
                  <div key={b.otherUserId} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={name} src={member?.profile?.avatar_url} size="md" />
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 truncate">{name}</p>
                        <p className="text-xs text-slate-500">
                          صافي المستحق لك بعد خصم أي ديون متقابلة
                        </p>
                      </div>
                    </div>
                    <span className="font-bold text-emerald-700 ltr-num shrink-0">
                      +{formatEGP(b.netPiasters, { fromPiasters: true })}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>ملخص الأرصدة الفردية</CardTitle>
            <Link to="/balances" className="text-xs font-semibold text-brand-700 hover:underline">
              التفاصيل والكشوف
            </Link>
          </CardHeader>
          {balances.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              ادعُ زملاءك في السكن لتظهر العلاقات المالية بينكم هنا.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {balances.slice(0, 5).map((b) => {
                const member = getMember(b.otherUserId);
                const name = member?.profile?.full_name ?? 'عضو';
                return (
                  <div key={b.otherUserId} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={name} src={member?.profile?.avatar_url} size="sm" />
                      <span className="text-sm font-medium text-slate-800 truncate">{name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge
                        variant={
                          b.netPiasters > 0
                            ? 'success'
                            : b.netPiasters < 0
                              ? 'danger'
                              : 'neutral'
                        }
                      >
                        {b.netPiasters > 0
                          ? 'يدين لك'
                          : b.netPiasters < 0
                            ? 'تدين له'
                            : 'متساوي'}
                      </Badge>
                      <span
                        className={cn(
                          'text-sm font-bold ltr-num whitespace-nowrap',
                          b.netPiasters > 0
                            ? 'text-emerald-700'
                            : b.netPiasters < 0
                              ? 'text-red-700'
                              : 'text-slate-500'
                        )}
                      >
                        {formatEGP(Math.abs(b.netPiasters), { fromPiasters: true })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Charts */}
      {expenses.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-brand-700" />
                توزيع المصروفات حسب التصنيف
              </CardTitle>
            </CardHeader>
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} margin={{ top: 8, right: 8, left: -12, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="name"
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={46}
                    tick={{ fontSize: 10, fill: '#475569' }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    formatter={(val: number) => [formatEGP(val), 'الإجمالي']}
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: '#E2E8F0',
                      fontFamily: 'IBM Plex Sans Arabic',
                    }}
                  />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                    {categoryData.map((_entry, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>تطور المصروفات الشهرية</CardTitle>
            </CardHeader>
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <defs>
                    <linearGradient id="brandGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F766E" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0F766E" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    formatter={(val: number) => [formatEGP(val), 'الإجمالي']}
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: '#E2E8F0',
                      fontFamily: 'IBM Plex Sans Arabic',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="#0F766E"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#brandGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      {/* Recent Expenses & Recent Payments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle>أحدث المصروفات</CardTitle>
            <Link to="/expenses" className="text-xs font-semibold text-brand-700 hover:underline">
              عرض الكل
            </Link>
          </CardHeader>
          {expenses.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">لا توجد مصروفات مسجلة بعد.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {expenses.slice(0, 5).map((exp) => {
                const payerName =
                  exp.paid_by === user?.id
                    ? 'أنت'
                    : getMember(exp.paid_by)?.profile?.full_name ?? 'عضو';
                return (
                  <div key={exp.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <CategoryIcon category={exp.category} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{exp.title}</p>
                        <p className="text-xs text-slate-500">
                          {payerName} • {formatDateAr(exp.expense_date)}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-slate-900 ltr-num shrink-0">
                      {formatEGP(exp.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>أحدث الدفعات والتسويات</CardTitle>
            <Link to="/settlements" className="text-xs font-semibold text-brand-700 hover:underline">
              عرض الكل
            </Link>
          </CardHeader>
          {settlements.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">لا توجد دفعات مسجلة بعد.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {settlements.slice(0, 5).map((s) => {
                const fromName =
                  s.from_user_id === user?.id
                    ? 'أنت'
                    : getMember(s.from_user_id)?.profile?.full_name ?? 'عضو';
                const toName =
                  s.to_user_id === user?.id
                    ? 'أنت'
                    : getMember(s.to_user_id)?.profile?.full_name ?? 'عضو';
                return (
                  <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {fromName} ← {toName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ar.paymentMethods[s.payment_method]} • {formatDateAr(s.payment_date)}
                      </p>
                    </div>
                    <div className="text-end shrink-0">
                      <p className="text-sm font-bold text-slate-900 ltr-num">
                        {formatEGP(s.amount)}
                      </p>
                      <Badge
                        variant={
                          s.status === 'confirmed'
                            ? 'success'
                            : s.status === 'pending'
                              ? 'warning'
                              : 'neutral'
                        }
                        className="mt-0.5"
                      >
                        {ar.settlementStatus[s.status]}
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
