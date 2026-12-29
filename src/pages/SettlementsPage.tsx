import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  Check,
  Plus,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ar, type SettlementStatus } from '@/i18n/ar';
import { useAuth } from '@/context/AuthContext';
import { useActiveGroup } from '@/context/GroupContext';
import { useGroupMembers } from '@/hooks/useGroups';
import {
  useCancelSettlement,
  useConfirmSettlement,
  useRejectSettlement,
  useSettlements,
} from '@/hooks/useSettlements';
import { formatDateAr, formatEGP } from '@/lib/money';
import { Avatar, Badge, Button, Card, EmptyState, Modal, Skeleton, Textarea } from '@/components/ui';
import { SettlementFormModal } from '@/components/settlements/SettlementFormModal';
import type { Settlement } from '@/types/database';
import { cn } from '@/lib/cn';

type FilterTab = 'all' | 'pending' | 'confirmed' | 'closed';

const statusBadgeVariant: Record<SettlementStatus, 'warning' | 'success' | 'danger' | 'neutral'> = {
  pending: 'warning',
  confirmed: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

export function SettlementsPage() {
  const { user } = useAuth();
  const { activeGroup } = useActiveGroup();
  const { data: members = [] } = useGroupMembers(activeGroup?.id ?? null);
  const { data: settlements = [], isLoading, error, refetch } = useSettlements(
    activeGroup?.id ?? null
  );

  const confirmMutation = useConfirmSettlement();
  const rejectMutation = useRejectSettlement();
  const cancelMutation = useCancelSettlement();

  const [tab, setTab] = useState<FilterTab>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [rejecting, setRejecting] = useState<Settlement | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const getMember = (id: string) => members.find((m) => m.user_id === id);

  const pendingForMe = useMemo(
    () => settlements.filter((s) => s.status === 'pending' && s.to_user_id === user?.id),
    [settlements, user?.id]
  );

  const filtered = useMemo(() => {
    if (tab === 'all') return settlements;
    if (tab === 'pending') return settlements.filter((s) => s.status === 'pending');
    if (tab === 'confirmed') return settlements.filter((s) => s.status === 'confirmed');
    return settlements.filter((s) => s.status === 'rejected' || s.status === 'cancelled');
  }, [settlements, tab]);

  const handleConfirm = async (s: Settlement) => {
    if (!activeGroup) return;
    try {
      await confirmMutation.mutateAsync({ settlementId: s.id, groupId: activeGroup.id });
      toast.success('تم تأكيد استلام الدفعة وتحديث الأرصدة فوراً');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذّر تأكيد الدفعة');
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !rejecting) return;
    try {
      await rejectMutation.mutateAsync({
        settlementId: rejecting.id,
        groupId: activeGroup.id,
        reason: rejectReason,
      });
      toast.success('تم رفض الدفعة');
      setRejecting(null);
      setRejectReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذّر رفض الدفعة');
    }
  };

  const handleCancel = async (s: Settlement) => {
    if (!activeGroup) return;
    if (!window.confirm('هل تريد إلغاء هذه الدفعة المعلقة؟')) return;
    try {
      await cancelMutation.mutateAsync({ settlementId: s.id, groupId: activeGroup.id });
      toast.success('تم إلغاء الدفعة');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذّر إلغاء الدفعة');
    }
  };

  if (!activeGroup) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="اختر أو أنشئ مجموعة سكن أولاً"
        description="لا يمكن عرض التسويات قبل الانضمام إلى مجموعة سكن."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">الدفعات والتسويات</h1>
          <p className="text-sm text-slate-500">
            سجل الدفعات النقدية أو عبر InstaPay — تُخصم فقط بعد تأكيد المستلم.
          </p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>
          تسجيل دفعة
        </Button>
      </div>

      {/* Pending confirmations alert */}
      {pendingForMe.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-amber-900">
              لديك {pendingForMe.length} دفعة بانتظار تأكيد الاستلام
            </p>
            <p className="text-xs text-amber-800 mt-0.5">
              يرجى التأكد من استلام المبلغ فعلياً قبل الضغط على «تأكيد الاستلام».
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setTab('pending')}>
            عرض المعلّقة
          </Button>
        </div>
      )}

      {/* Filter tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['all', 'الكل'],
            ['pending', 'بانتظار التأكيد'],
            ['confirmed', 'المؤكدة'],
            ['closed', 'المرفوضة / الملغاة'],
          ] as Array<[FilterTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              'px-3.5 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors',
              tab === key
                ? 'bg-brand-700 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : error ? (
        <Card className="text-center py-10 space-y-3">
          <p className="text-sm text-red-600">حدث خطأ أثناء تحميل التسويات.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            إعادة المحاولة
          </Button>
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight className="h-6 w-6" />}
          title="لا توجد دفعات في هذا القسم"
          description="عند تسديد مبلغ لزميلك في السكن سجّل الدفعة هنا ليؤكد استلامها."
          action={
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>
              تسجيل دفعة جديدة
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((s) => {
            const fromMember = getMember(s.from_user_id);
            const toMember = getMember(s.to_user_id);
            const fromName = s.from_user_id === user?.id ? 'أنت' : fromMember?.profile?.full_name ?? 'عضو';
            const toName = s.to_user_id === user?.id ? 'أنت' : toMember?.profile?.full_name ?? 'عضو';
            const isReceiver = s.to_user_id === user?.id;
            const isSender = s.from_user_id === user?.id;

            return (
              <Card key={s.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <Avatar
                      name={isReceiver ? fromName : toName}
                      src={isReceiver ? fromMember?.profile?.avatar_url : toMember?.profile?.avatar_url}
                      size="md"
                    />
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold text-slate-900">
                        {fromName} <span className="text-slate-400 font-normal">←</span> {toName}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          {s.payment_method === 'instapay' ? (
                            <Smartphone className="h-3.5 w-3.5 text-brand-700" />
                          ) : (
                            <Banknote className="h-3.5 w-3.5 text-emerald-700" />
                          )}
                          {ar.paymentMethods[s.payment_method]}
                        </span>
                        <span>•</span>
                        <span>{formatDateAr(s.payment_date)}</span>
                      </div>
                      {s.note && <p className="text-xs text-slate-600">{s.note}</p>}
                      {s.rejection_reason && (
                        <p className="text-xs text-red-600">سبب الرفض: {s.rejection_reason}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className="text-lg font-bold text-slate-900 ltr-num">
                      {formatEGP(s.amount)}
                    </span>
                    <Badge variant={statusBadgeVariant[s.status]}>
                      {ar.settlementStatus[s.status]}
                    </Badge>
                  </div>
                </div>

                {/* State-machine actions */}
                {s.status === 'pending' && (isReceiver || isSender) && (
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                    {isReceiver && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 sm:flex-none text-red-600 border-red-200 hover:bg-red-50"
                          leftIcon={<X className="h-4 w-4" />}
                          onClick={() => {
                            setRejecting(s);
                            setRejectReason('');
                          }}
                        >
                          رفض
                        </Button>
                        <Button
                          variant="success"
                          size="sm"
                          className="flex-1 sm:flex-none"
                          leftIcon={<Check className="h-4 w-4" />}
                          isLoading={confirmMutation.isPending}
                          onClick={() => void handleConfirm(s)}
                        >
                          تأكيد الاستلام
                        </Button>
                      </>
                    )}
                    {isSender && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full sm:w-auto text-slate-600"
                        isLoading={cancelMutation.isPending}
                        onClick={() => void handleCancel(s)}
                      >
                        إلغاء الدفعة
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <SettlementFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        groupId={activeGroup.id}
        members={members}
      />

      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="رفض الدفعة"
        description="يمكنك كتابة سبب الرفض ليظهر للمرسل."
        size="sm"
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <Textarea
            label="سبب الرفض (اختياري)"
            placeholder="مثال: لم يصل التحويل بعد على حساب InstaPay"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejecting(null)}>
              إلغاء
            </Button>
            <Button variant="danger" type="submit" isLoading={rejectMutation.isPending}>
              تأكيد الرفض
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
