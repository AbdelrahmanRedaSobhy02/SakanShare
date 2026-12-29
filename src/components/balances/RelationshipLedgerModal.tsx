import { ArrowLeftRight, Receipt, Send } from 'lucide-react';
import { ar, type ExpenseCategory, type PaymentMethod } from '@/i18n/ar';
import { formatDateAr, formatEGP } from '@/lib/money';
import type { LedgerEntry, PairwiseBalance } from '@/lib/balances';
import { Avatar, Badge, Button, Modal } from '@/components/ui';
import type { Profile } from '@/types/database';
import { cn } from '@/lib/cn';

interface RelationshipLedgerModalProps {
  open: boolean;
  onClose: () => void;
  otherProfile?: Profile;
  otherName: string;
  balance: PairwiseBalance | null;
  entries: LedgerEntry[];
  onRecordPayment: () => void;
}

export function RelationshipLedgerModal({
  open,
  onClose,
  otherProfile,
  otherName,
  balance,
  entries,
  onRecordPayment,
}: RelationshipLedgerModalProps) {
  const net = balance?.netPiasters ?? 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`كشف الحساب مع ${otherName}`}
      description="جميع المصروفات والدفعات المؤثرة في صافي العلاقة المالية بينكما."
      size="lg"
    >
      <div className="space-y-5">
        {/* Net summary card */}
        <div
          className={cn(
            'rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-4',
            net > 0
              ? 'bg-emerald-50/70 border-emerald-200'
              : net < 0
                ? 'bg-red-50/70 border-red-200'
                : 'bg-slate-50 border-slate-200'
          )}
        >
          <div className="flex items-center gap-3">
            <Avatar name={otherName} src={otherProfile?.avatar_url} size="lg" />
            <div>
              <p className="text-xs font-medium text-slate-600">صافي الرصيد الحالي</p>
              <p
                className={cn(
                  'text-2xl font-bold ltr-num',
                  net > 0 ? 'text-emerald-700' : net < 0 ? 'text-red-700' : 'text-slate-700'
                )}
              >
                {formatEGP(Math.abs(net), { fromPiasters: true })}
              </p>
              <p className="text-xs font-medium text-slate-700 mt-0.5">
                {net > 0
                  ? `${otherName} يدين لك بهذا المبلغ`
                  : net < 0
                    ? `أنت تدين لـ ${otherName} بهذا المبلغ`
                    : 'الحساب متوازن بينكما تماماً'}
              </p>
            </div>
          </div>

          {net < 0 && (
            <Button
              size="sm"
              leftIcon={<Send className="h-4 w-4" />}
              onClick={onRecordPayment}
            >
              تسجيل دفعة
            </Button>
          )}
        </div>

        {/* Breakdown numbers */}
        {balance && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div className="rounded-xl border border-slate-200 p-2.5">
              <p className="text-[11px] text-slate-500">مصروفات له</p>
              <p className="text-sm font-semibold text-slate-900 ltr-num mt-0.5">
                {formatEGP(balance.grossOtherOwesMePiasters, { fromPiasters: true })}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-2.5">
              <p className="text-[11px] text-slate-500">مصروفات لك</p>
              <p className="text-sm font-semibold text-slate-900 ltr-num mt-0.5">
                {formatEGP(balance.grossIOweOtherPiasters, { fromPiasters: true })}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-2.5">
              <p className="text-[11px] text-slate-500">دفعات مؤكدة منه</p>
              <p className="text-sm font-semibold text-emerald-700 ltr-num mt-0.5">
                {formatEGP(balance.confirmedOtherPaidMePiasters, { fromPiasters: true })}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-2.5">
              <p className="text-[11px] text-slate-500">دفعات مؤكدة منك</p>
              <p className="text-sm font-semibold text-brand-700 ltr-num mt-0.5">
                {formatEGP(balance.confirmedIPaidOtherPiasters, { fromPiasters: true })}
              </p>
            </div>
          </div>
        )}

        {/* Ledger entries */}
        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-slate-900">
            سجل المعاملات ({entries.length})
          </h4>
          {entries.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              لا توجد معاملات مالية بينكما بعد.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
              {entries.map((entry) => {
                const isExpense = entry.kind === 'expense';
                const subtitle = isExpense
                  ? ar.categories[entry.categoryOrMethod as ExpenseCategory] ?? entry.categoryOrMethod
                  : ar.paymentMethods[entry.categoryOrMethod as PaymentMethod] ?? entry.categoryOrMethod;

                return (
                  <div
                    key={entry.id}
                    className={cn(
                      'p-3.5 flex items-center justify-between gap-3 bg-white',
                      entry.isPendingOrInactive && 'bg-slate-50/70 opacity-85'
                    )}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={cn(
                          'flex h-9 w-9 items-center justify-center rounded-xl shrink-0',
                          isExpense ? 'bg-slate-100 text-slate-600' : 'bg-brand-50 text-brand-700'
                        )}
                      >
                        {isExpense ? (
                          <Receipt className="h-4 w-4" />
                        ) : (
                          <ArrowLeftRight className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{entry.title}</p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                          <span>{entry.directionLabel}</span>
                          <span>•</span>
                          <span>{subtitle}</span>
                          <span>•</span>
                          <span>{formatDateAr(entry.date)}</span>
                        </div>
                        {entry.settlementStatus && entry.settlementStatus !== 'confirmed' && (
                          <Badge
                            variant={entry.settlementStatus === 'pending' ? 'warning' : 'neutral'}
                            className="mt-1"
                          >
                            {ar.settlementStatus[entry.settlementStatus]} — لا تؤثر على الرصيد
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="text-end shrink-0">
                      <p
                        className={cn(
                          'text-sm font-bold ltr-num',
                          entry.isPendingOrInactive
                            ? 'text-slate-500 line-through'
                            : entry.impactOnNetPiasters > 0
                              ? 'text-emerald-700'
                              : 'text-red-700'
                        )}
                      >
                        {entry.isPendingOrInactive
                          ? formatEGP(entry.amountPiasters, { fromPiasters: true })
                          : formatEGP(entry.impactOnNetPiasters, {
                              fromPiasters: true,
                              showSign: true,
                            })}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {entry.isPendingOrInactive
                          ? 'غير محسوبة'
                          : entry.impactOnNetPiasters > 0
                            ? 'لصالحك'
                            : 'عليك'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
