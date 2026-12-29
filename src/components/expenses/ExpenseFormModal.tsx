import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, FileImage, ImagePlus, Info, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ar, EXPENSE_CATEGORIES, type ExpenseCategory, type SplitType } from '@/i18n/ar';
import { useAuth } from '@/context/AuthContext';
import {
  ALLOWED_RECEIPT_TYPES,
  MAX_RECEIPT_SIZE,
  useCreateExpense,
  useUpdateExpense,
} from '@/hooks/useExpenses';
import {
  formatEGP,
  fromPiasters,
  getTodayIsoDate,
  parseEgpToPiasters,
  piastersToDecimalString,
  toPiasters,
} from '@/lib/money';
import {
  calculateEqualSplitPiasters,
  toParticipantPayload,
  validateCustomSplitPiasters,
  type SplitResult,
} from '@/lib/splitting';
import { expenseFormSchema } from '@/lib/validation';
import { Avatar, Badge, Button, Input, Modal, Select, Textarea } from '@/components/ui';
import type { Expense, GroupMember } from '@/types/database';
import { cn } from '@/lib/cn';

interface ExpenseFormModalProps {
  open: boolean;
  onClose: () => void;
  groupId: string;
  members: GroupMember[];
  editingExpense?: Expense | null;
}

export function ExpenseFormModal({
  open,
  onClose,
  groupId,
  members,
  editingExpense,
}: ExpenseFormModalProps) {
  const { user } = useAuth();
  const createExpense = useCreateExpense();
  const updateExpense = useUpdateExpense();
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const activeMembers = useMemo(
    () => members.filter((m) => m.is_active),
    [members]
  );

  const payerId = editingExpense?.paid_by ?? user?.id ?? '';
  const payerName =
    members.find((m) => m.user_id === payerId)?.profile?.full_name ?? 'أنت';

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('groceries');
  const [expenseDate, setExpenseDate] = useState(getTodayIsoDate());
  const [description, setDescription] = useState('');
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [clearExistingReceipt, setClearExistingReceipt] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setReceiptFile(null);
    setClearExistingReceipt(false);

    if (editingExpense) {
      setTitle(editingExpense.title);
      setAmount(piastersToDecimalString(toPiasters(editingExpense.amount)));
      setCategory(editingExpense.category);
      setExpenseDate(editingExpense.expense_date);
      setDescription(editingExpense.description ?? '');
      setSplitType(editingExpense.split_type);
      const partIds = (editingExpense.participants ?? []).map((p) => p.user_id);
      setSelectedIds(partIds);
      const map: Record<string, string> = {};
      for (const p of editingExpense.participants ?? []) {
        map[p.user_id] = piastersToDecimalString(toPiasters(p.share_amount));
      }
      setCustomInputs(map);
    } else {
      setTitle('');
      setAmount('');
      setCategory('groceries');
      setExpenseDate(getTodayIsoDate());
      setDescription('');
      setSplitType('equal');
      // Default to selecting all active members (user can freely uncheck anyone, including themselves)
      setSelectedIds(activeMembers.map((m) => m.user_id));
      setCustomInputs({});
    }
  }, [open, editingExpense, activeMembers]);

  const parsedTotalPiasters = useMemo(() => {
    try {
      const p = parseEgpToPiasters(amount);
      return p > 0 ? p : null;
    } catch {
      return null;
    }
  }, [amount]);

  const splitPreview = useMemo<{
    valid: boolean;
    error?: string;
    results: SplitResult[];
    remainingPiasters: number;
  }>(() => {
    if (!parsedTotalPiasters) {
      return { valid: false, results: [], remainingPiasters: 0 };
    }
    if (selectedIds.length === 0) {
      return {
        valid: false,
        error: 'اختر عضواً واحداً على الأقل لمشاركة المصروف.',
        results: [],
        remainingPiasters: parsedTotalPiasters,
      };
    }

    if (splitType === 'equal') {
      try {
        const results = calculateEqualSplitPiasters(parsedTotalPiasters, selectedIds, payerId);
        return { valid: true, results, remainingPiasters: 0 };
      } catch (err) {
        return {
          valid: false,
          error: err instanceof Error ? err.message : 'تعذّر حساب التقسيم.',
          results: [],
          remainingPiasters: parsedTotalPiasters,
        };
      }
    }

    // Custom split validation
    const shares: Array<{ user_id: string; share_piasters: number }> = [];
    for (const uid of selectedIds) {
      const raw = customInputs[uid] ?? '';
      let p = 0;
      try {
        p = raw.trim() ? parseEgpToPiasters(raw) : 0;
      } catch {
        return {
          valid: false,
          error: 'أدخل قيماً صحيحة بحد أقصى رقمين عشريين في المبالغ المخصصة.',
          results: [],
          remainingPiasters: parsedTotalPiasters,
        };
      }
      shares.push({ user_id: uid, share_piasters: p });
    }
    const check = validateCustomSplitPiasters(parsedTotalPiasters, shares);
    return {
      valid: check.valid,
      error: check.error,
      results: check.results,
      remainingPiasters: check.remainingPiasters,
    };
  }, [parsedTotalPiasters, selectedIds, splitType, payerId, customInputs]);

  const toggleMember = (memberId: string) => {
    setSelectedIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const prefillCustomFromEqual = () => {
    if (!parsedTotalPiasters || selectedIds.length === 0) return;
    try {
      const eq = calculateEqualSplitPiasters(parsedTotalPiasters, selectedIds, payerId);
      const next: Record<string, string> = {};
      for (const r of eq) next[r.user_id] = r.share_decimal;
      setCustomInputs(next);
    } catch {
      // ignore invalid amount
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_RECEIPT_TYPES.includes(file.type)) {
      toast.error('يُسمح فقط بصور JPEG أو PNG أو WebP.');
      return;
    }
    if (file.size > MAX_RECEIPT_SIZE) {
      toast.error('حجم صورة الإيصال يجب ألا يتجاوز 5 ميجابايت.');
      return;
    }
    setReceiptFile(file);
    setClearExistingReceipt(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = expenseFormSchema.safeParse({
      title,
      amount,
      category,
      expense_date: expenseDate,
      description,
      split_type: splitType,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'يرجى مراجعة بيانات المصروف.');
      return;
    }

    if (!splitPreview.valid || !parsedTotalPiasters) {
      setError(splitPreview.error ?? 'يرجى مراجعة توزيع المصروف على الأعضاء.');
      return;
    }

    const payload = {
      groupId,
      title: parsed.data.title,
      amount: fromPiasters(parsedTotalPiasters),
      category: parsed.data.category as ExpenseCategory,
      splitType: parsed.data.split_type,
      expenseDate: parsed.data.expense_date,
      description: parsed.data.description,
      participants: toParticipantPayload(splitPreview.results),
      receiptFile,
    };

    try {
      if (editingExpense) {
        await updateExpense.mutateAsync({
          ...payload,
          expenseId: editingExpense.id,
          clearReceipt: clearExistingReceipt,
        });
        toast.success('تم تحديث المصروف بنجاح');
      } else {
        await createExpense.mutateAsync(payload);
        toast.success('تم تسجيل المصروف وتحديث الأرصدة');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حفظ المصروف.');
    }
  };

  const isSaving = createExpense.isPending || updateExpense.isPending;
  const memberName = (id: string) =>
    members.find((m) => m.user_id === id)?.profile?.full_name ?? 'عضو';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingExpense ? 'تعديل المصروف' : 'إضافة مصروف جديد'}
      description={`الدافع: ${payerName}${payerId === user?.id ? ' (أنت)' : ''}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <Input
              label="عنوان المصروف"
              placeholder="مثال: فاتورة الإنترنت لشهر ديسمبر"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <Input
            label="المبلغ الإجمالي"
            type="text"
            inputMode="decimal"
            dir="ltr"
            placeholder="600.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            endAddon={ar.currency}
            required
          />

          <Select
            label="التصنيف"
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
          >
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {ar.categories[cat]}
              </option>
            ))}
          </Select>

          <Input
            label="تاريخ المصروف"
            type="date"
            dir="ltr"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            required
          />

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              صورة الفاتورة / الإيصال <span className="text-xs text-slate-400">(اختياري)</span>
            </label>
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleFileChange}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="hidden"
              onChange={handleFileChange}
            />
            {receiptFile ? (
              <div className="flex items-center justify-between gap-2 min-h-[44px] rounded-xl border border-brand-200 bg-brand-50 px-3">
                <span className="flex items-center gap-2 text-xs font-medium text-brand-800 truncate">
                  <FileImage className="h-4 w-4 shrink-0" />
                  <span className="truncate">{receiptFile.name}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setReceiptFile(null);
                    if (galleryInputRef.current) galleryInputRef.current.value = '';
                    if (cameraInputRef.current) cameraInputRef.current.value = '';
                  }}
                  className="text-red-600 hover:bg-red-100 rounded-lg p-2 shrink-0"
                  aria-label="إزالة الصورة"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ) : editingExpense?.receipt_path && !clearExistingReceipt ? (
              <div className="flex items-center justify-between gap-2 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3">
                <span className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <FileImage className="h-4 w-4 text-brand-700" />
                  يوجد إيصال مرفق
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="rounded-lg p-2 text-brand-700 hover:bg-brand-50"
                    title="التقاط بالكاميرا"
                    aria-label="التقاط صورة جديدة بالكاميرا"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="text-xs font-medium text-brand-700 hover:underline px-1.5"
                  >
                    استبدال
                  </button>
                  <button
                    type="button"
                    onClick={() => setClearExistingReceipt(true)}
                    className="text-red-600 hover:bg-red-100 rounded-lg p-2"
                    aria-label="حذف الإيصال"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-400 bg-brand-50/40 text-xs sm:text-sm font-medium text-brand-800 hover:bg-brand-50 transition-colors px-2"
                >
                  <Camera className="h-4 w-4 shrink-0" />
                  <span>الكاميرا</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 text-xs sm:text-sm font-medium text-slate-600 hover:border-brand-500 hover:bg-brand-50/40 hover:text-brand-700 transition-colors px-2"
                >
                  <ImagePlus className="h-4 w-4 shrink-0" />
                  <span>المعرض</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Participant selection */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">الأعضاء المشاركون في المصروف</h3>
              <p className="text-xs text-slate-500">
                اختر فقط من استفاد من هذا المصروف. إذا اخترت الدافع فلن يُحسب نصيبه كدين.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSelectedIds(activeMembers.map((m) => m.user_id))}
                className="font-medium text-brand-700 hover:underline"
              >
                تحديد الكل
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => setSelectedIds(activeMembers.filter((m) => m.user_id !== payerId).map((m) => m.user_id))}
                className="font-medium text-slate-600 hover:underline"
              >
                بدون الدافع
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {activeMembers.map((member) => {
              const selected = selectedIds.includes(member.user_id);
              const name = member.profile?.full_name ?? 'عضو';
              const isPayer = member.user_id === payerId;
              return (
                <button
                  key={member.user_id}
                  type="button"
                  onClick={() => toggleMember(member.user_id)}
                  className={cn(
                    'flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-all',
                    selected
                      ? 'border-brand-600 bg-brand-50 text-brand-900 font-medium ring-1 ring-brand-500/20'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  )}
                >
                  <Avatar name={name} src={member.profile?.avatar_url} size="xs" />
                  <span>{name}</span>
                  {isPayer && <span className="text-[10px] text-slate-500">(الدافع)</span>}
                  {selected && <Check className="h-3.5 w-3.5 text-brand-700" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Split type selector */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setSplitType('equal')}
              className={cn(
                'py-2 rounded-lg text-sm font-medium transition-colors',
                splitType === 'equal'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              {ar.splitTypes.equal}
            </button>
            <button
              type="button"
              onClick={() => {
                setSplitType('custom');
                if (Object.keys(customInputs).length === 0) {
                  prefillCustomFromEqual();
                }
              }}
              className={cn(
                'py-2 rounded-lg text-sm font-medium transition-colors',
                splitType === 'custom'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              {ar.splitTypes.custom}
            </button>
          </div>

          {/* Exact split preview / custom editor */}
          {parsedTotalPiasters && selectedIds.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700">معاينة التوزيع الدقيقة</span>
                {splitType === 'custom' && (
                  <span
                    className={cn(
                      'font-semibold ltr-num',
                      splitPreview.remainingPiasters === 0 ? 'text-emerald-700' : 'text-red-600'
                    )}
                  >
                    {splitPreview.remainingPiasters === 0
                      ? 'متوازن ✓'
                      : `المتبقي: ${formatEGP(splitPreview.remainingPiasters, { fromPiasters: true })}`}
                  </span>
                )}
              </div>

              {splitType === 'equal' ? (
                <div className="divide-y divide-slate-200/70">
                  {splitPreview.results.map((r) => {
                    const isPayer = r.user_id === payerId;
                    return (
                      <div
                        key={r.user_id}
                        className="py-2 flex items-center justify-between gap-2 text-sm"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-medium text-slate-800 truncate">
                            {memberName(r.user_id)}
                          </span>
                          {isPayer ? (
                            <Badge variant="neutral">حصتك (ليست ديناً)</Badge>
                          ) : (
                            <Badge variant="warning">يدين لـ {payerName}</Badge>
                          )}
                        </div>
                        <span className="font-semibold text-slate-900 ltr-num">
                          {formatEGP(r.share_piasters, { fromPiasters: true })}
                        </span>
                      </div>
                    );
                  })}
                  {parsedTotalPiasters % selectedIds.length !== 0 && (
                    <p className="pt-2 text-[11px] text-slate-500 flex items-start gap-1.5">
                      <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-brand-600" />
                      تم توزيع القروش المتبقية تلقائياً (الدافع أولاً إن كان مشاركاً، وإلا حسب
                      الترتيب الثابت للمعرف) ليطابق المجموع الإجمالي بدقة 100%.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedIds.map((uid) => {
                    const isPayer = uid === payerId;
                    return (
                      <div key={uid} className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-800 truncate">
                            {memberName(uid)}{' '}
                            {isPayer && (
                              <span className="text-xs font-normal text-slate-500">
                                (الدافع - لا يُحسب كدين)
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="w-28 sm:w-36 shrink-0">
                          <Input
                            type="text"
                            inputMode="decimal"
                            dir="ltr"
                            placeholder="0.00"
                            value={customInputs[uid] ?? ''}
                            onChange={(e) =>
                              setCustomInputs((prev) => ({ ...prev, [uid]: e.target.value }))
                            }
                            endAddon={ar.currency}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={prefillCustomFromEqual}
                      className="text-xs font-medium text-brand-700 hover:underline"
                    >
                      تعبئة تلقائية بالتساوي
                    </button>
                  </div>
                </div>
              )}

              {splitPreview.error && (
                <p className="text-xs font-medium text-red-600 pt-1">{splitPreview.error}</p>
              )}
            </div>
          )}
        </div>

        <Textarea
          label="ملاحظات إضافية (اختياري)"
          placeholder="أي تفاصيل حول الفاتورة أو سبب التقسيم..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
        />

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t border-slate-100">
          <Button variant="outline" onClick={onClose} className="w-full sm:w-auto">
            إلغاء
          </Button>
          <Button type="submit" isLoading={isSaving} className="w-full sm:w-auto">
            {editingExpense ? 'حفظ التعديلات' : 'حفظ المصروف'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
