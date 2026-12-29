import { useMemo, useState } from 'react';
import {
  FileImage,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { ar, EXPENSE_CATEGORIES, type ExpenseCategory } from '@/i18n/ar';
import { useAuth } from '@/context/AuthContext';
import { useActiveGroup } from '@/context/GroupContext';
import { useGroupMembers } from '@/hooks/useGroups';
import { useExpenses, useSoftDeleteExpense } from '@/hooks/useExpenses';
import { formatDateAr, formatEGP, toPiasters } from '@/lib/money';
import { Badge, Button, Card, EmptyState, Input, Select, Skeleton } from '@/components/ui';
import { CategoryIcon } from '@/components/expenses/CategoryIcon';
import { ExpenseFormModal } from '@/components/expenses/ExpenseFormModal';
import { ReceiptViewerModal } from '@/components/expenses/ReceiptViewerModal';
import type { Expense } from '@/types/database';

interface ExpensesPageProps {
  externalAddOpen?: boolean;
  onExternalAddClose?: () => void;
}

export function ExpensesPage({ externalAddOpen, onExternalAddClose }: ExpensesPageProps) {
  const { user } = useAuth();
  const { activeGroup } = useActiveGroup();
  const { data: members = [] } = useGroupMembers(activeGroup?.id ?? null);
  const { data: expenses = [], isLoading, error, refetch } = useExpenses(activeGroup?.id ?? null);
  const softDelete = useSoftDeleteExpense();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ExpenseCategory | 'all'>('all');
  const [payerFilter, setPayerFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<Expense | null>(null);

  const myRole = members.find((m) => m.user_id === user?.id)?.role;
  const isAdmin = myRole === 'owner' || myRole === 'admin';

  const memberName = (id: string) =>
    members.find((m) => m.user_id === id)?.profile?.full_name ?? 'عضو';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (categoryFilter !== 'all' && exp.category !== categoryFilter) return false;
      if (payerFilter !== 'all' && exp.paid_by !== payerFilter) return false;
      if (q && !exp.title.toLowerCase().includes(q) && !(exp.description ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [expenses, search, categoryFilter, payerFilter]);

  const filteredTotalPiasters = useMemo(
    () => filtered.reduce((sum, e) => sum + toPiasters(e.amount), 0),
    [filtered]
  );

  const handleDelete = async (exp: Expense) => {
    if (!activeGroup) return;
    if (!window.confirm(`هل تريد حذف المصروف "${exp.title}"؟ سيتم تحديث الأرصدة مع الاحتفاظ بسجل التدقيق.`)) {
      return;
    }
    try {
      await softDelete.mutateAsync({ expenseId: exp.id, groupId: activeGroup.id });
      toast.success('تم حذف المصروف وتحديث الأرصدة');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذّر حذف المصروف');
    }
  };

  if (!activeGroup) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="اختر أو أنشئ مجموعة سكن أولاً"
        description="لا يمكن عرض المصروفات قبل الانضمام إلى مجموعة سكن."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">المصروفات</h1>
          <p className="text-sm text-slate-500">
            {activeGroup.name} • إجمالي المعروض:{' '}
            <span className="font-semibold text-slate-800 ltr-num">
              {formatEGP(filteredTotalPiasters, { fromPiasters: true })}
            </span>
          </p>
        </div>
        <Button
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => {
            setEditingExpense(null);
            setModalOpen(true);
          }}
        >
          {ar.nav.addExpense}
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            placeholder="ابحث في العنوان أو الملاحظات..."
            startIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as ExpenseCategory | 'all')}
          >
            <option value="all">كل التصنيفات</option>
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {ar.categories[cat]}
              </option>
            ))}
          </Select>
          <Select value={payerFilter} onChange={(e) => setPayerFilter(e.target.value)}>
            <option value="all">كل الدافعين</option>
            {members.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.profile?.full_name ?? 'عضو'}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : error ? (
        <Card className="text-center py-10 space-y-3">
          <p className="text-sm text-red-600">حدث خطأ أثناء تحميل المصروفات.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            إعادة المحاولة
          </Button>
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-6 w-6" />}
          title={expenses.length === 0 ? 'لم تُسجّل أي مصروفات بعد' : 'لا توجد مصروفات مطابقة للبحث'}
          description={
            expenses.length === 0
              ? 'ابدأ بإضافة أول فاتورة أو مصروف مشترك لتقسيمه تلقائياً بين الأعضاء.'
              : 'جرّب تغيير كلمات البحث أو إزالة الفلاتر.'
          }
          action={
            expenses.length === 0 ? (
              <Button
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => {
                  setEditingExpense(null);
                  setModalOpen(true);
                }}
              >
                إضافة أول مصروف
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((exp) => {
            const canManage = exp.paid_by === user?.id || isAdmin;
            const myShare = exp.participants?.find((p) => p.user_id === user?.id);
            const payerLabel = exp.payer?.full_name ?? memberName(exp.paid_by);
            const participantsCount = exp.participants?.length ?? 0;

            return (
              <Card key={exp.id} className="p-4 hover:border-slate-300 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <CategoryIcon category={exp.category} />
                    <div className="min-w-0 space-y-1">
                      <h3 className="font-semibold text-slate-900 break-words sm:truncate">{exp.title}</h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span>
                          دفعها:{' '}
                          <strong className="text-slate-700 font-medium">
                            {exp.paid_by === user?.id ? 'أنت' : payerLabel}
                          </strong>
                        </span>
                        <span>•</span>
                        <span>{formatDateAr(exp.expense_date)}</span>
                        <span>•</span>
                        <span>{ar.categories[exp.category]}</span>
                        <span>•</span>
                        <span>{participantsCount} مشارك</span>
                      </div>
                      {exp.description && (
                        <p className="text-xs text-slate-500 line-clamp-1">{exp.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <Badge variant="neutral">{ar.splitTypes[exp.split_type]}</Badge>
                        {myShare && exp.paid_by !== user?.id && (
                          <Badge variant="danger">
                            حصتك: <span className="ltr-num">{formatEGP(myShare.share_amount)}</span>
                          </Badge>
                        )}
                        {myShare && exp.paid_by === user?.id && (
                          <Badge variant="brand">
                            استهلاكك: <span className="ltr-num">{formatEGP(myShare.share_amount)}</span>
                          </Badge>
                        )}
                        {!myShare && <Badge variant="success">لست مشاركاً</Badge>}
                      </div>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 pt-2.5 sm:pt-0 border-t border-slate-100 sm:border-t-0 shrink-0">
                    <span className="text-base sm:text-lg font-bold text-slate-900 ltr-num whitespace-nowrap">
                      {formatEGP(exp.amount)}
                    </span>
                    <div className="flex items-center gap-1">
                      {exp.receipt_path && (
                        <button
                          type="button"
                          onClick={() => setViewingReceipt(exp)}
                          title="عرض الإيصال"
                          aria-label="عرض الإيصال"
                          className="flex h-9 w-9 items-center justify-center rounded-xl text-brand-700 hover:bg-brand-50 transition-colors"
                        >
                          <FileImage className="h-4.5 w-4.5" />
                        </button>
                      )}
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingExpense(exp);
                              setModalOpen(true);
                            }}
                            title="تعديل"
                            aria-label="تعديل"
                            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(exp)}
                            title="حذف"
                            aria-label="حذف"
                            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ExpenseFormModal
        open={modalOpen || Boolean(externalAddOpen)}
        onClose={() => {
          setModalOpen(false);
          setEditingExpense(null);
          onExternalAddClose?.();
        }}
        groupId={activeGroup.id}
        members={members}
        editingExpense={editingExpense}
      />

      <ReceiptViewerModal
        open={Boolean(viewingReceipt)}
        onClose={() => setViewingReceipt(null)}
        title={viewingReceipt?.title ?? ''}
        receiptPath={viewingReceipt?.receipt_path ?? null}
      />
    </div>
  );
}
