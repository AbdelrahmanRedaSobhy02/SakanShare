import { useEffect, useState } from 'react';
import { Banknote, Info, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { ar, type PaymentMethod } from '@/i18n/ar';
import { useAuth } from '@/context/AuthContext';
import { useRecordSettlement } from '@/hooks/useSettlements';
import {
  fromPiasters,
  getTodayIsoDate,
  parseEgpToPiasters,
  piastersToDecimalString,
} from '@/lib/money';
import { settlementFormSchema } from '@/lib/validation';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import type { GroupMember } from '@/types/database';
import { cn } from '@/lib/cn';

interface SettlementFormModalProps {
  open: boolean;
  onClose: () => void;
  groupId: string;
  members: GroupMember[];
  initialToUserId?: string;
  suggestedAmountPiasters?: number;
}

export function SettlementFormModal({
  open,
  onClose,
  groupId,
  members,
  initialToUserId,
  suggestedAmountPiasters,
}: SettlementFormModalProps) {
  const { user } = useAuth();
  const recordSettlement = useRecordSettlement();

  const recipients = members.filter((m) => m.is_active && m.user_id !== user?.id);

  const [toUserId, setToUserId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('instapay');
  const [paymentDate, setPaymentDate] = useState(getTodayIsoDate());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setToUserId(initialToUserId ?? recipients[0]?.user_id ?? '');
    setAmount(
      suggestedAmountPiasters && suggestedAmountPiasters > 0
        ? piastersToDecimalString(suggestedAmountPiasters)
        : ''
    );
    setPaymentMethod('instapay');
    setPaymentDate(getTodayIsoDate());
    setNote('');
  }, [open, initialToUserId, suggestedAmountPiasters]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = settlementFormSchema.safeParse({
      to_user_id: toUserId,
      amount,
      payment_method: paymentMethod,
      payment_date: paymentDate,
      note,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'يرجى مراجعة بيانات الدفعة.');
      return;
    }

    try {
      const piasters = parseEgpToPiasters(parsed.data.amount);
      await recordSettlement.mutateAsync({
        groupId,
        toUserId: parsed.data.to_user_id,
        amount: fromPiasters(piasters),
        paymentMethod: parsed.data.payment_method as PaymentMethod,
        paymentDate: parsed.data.payment_date,
        note: parsed.data.note,
      });
      toast.success('تم تسجيل الدفعة وبانتظار تأكيد المستلم لتحديث الرصيد');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تسجيل الدفعة.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="تسجيل دفعة جديدة"
      description="تُخصم الدفعة من الرصيد فقط بعد تأكيد المستلم."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-start gap-2 text-xs text-amber-900">
          <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            ستُسجَّل الدفعة بحالة <strong>بانتظار التأكيد</strong>. لا يتأثر صافي الرصيد حتى يقوم
            العضو المستلم بتأكيد الاستلام.
          </span>
        </div>

        <Select
          label="إلى العضو (المستلم)"
          value={toUserId}
          onChange={(e) => setToUserId(e.target.value)}
          required
        >
          {recipients.length === 0 && <option value="">لا يوجد أعضاء آخرون</option>}
          {recipients.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {m.profile?.full_name ?? 'عضو'}
            </option>
          ))}
        </Select>

        <Input
          label="المبلغ المدفوع"
          type="text"
          inputMode="decimal"
          dir="ltr"
          placeholder="200.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          endAddon={ar.currency}
          required
        />

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700">طريقة الدفع</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPaymentMethod('instapay')}
              className={cn(
                'flex items-center justify-center gap-2 h-11 rounded-xl border text-sm font-medium transition-all',
                paymentMethod === 'instapay'
                  ? 'border-brand-600 bg-brand-50 text-brand-800 ring-1 ring-brand-500/20'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              )}
            >
              <Smartphone className="h-4 w-4" />
              {ar.paymentMethods.instapay}
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('cash')}
              className={cn(
                'flex items-center justify-center gap-2 h-11 rounded-xl border text-sm font-medium transition-all',
                paymentMethod === 'cash'
                  ? 'border-brand-600 bg-brand-50 text-brand-800 ring-1 ring-brand-500/20'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              )}
            >
              <Banknote className="h-4 w-4" />
              {ar.paymentMethods.cash}
            </button>
          </div>
        </div>

        <Input
          label="تاريخ الدفع"
          type="date"
          dir="ltr"
          value={paymentDate}
          onChange={(e) => setPaymentDate(e.target.value)}
          required
        />

        <Textarea
          label="ملاحظة (اختياري)"
          placeholder="مثال: رقم مرجع تحويل InstaPay أو تفاصيل التسليم"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button
            type="submit"
            isLoading={recordSettlement.isPending}
            disabled={recipients.length === 0}
          >
            إرسال الدفعة للتأكيد
          </Button>
        </div>
      </form>
    </Modal>
  );
}
