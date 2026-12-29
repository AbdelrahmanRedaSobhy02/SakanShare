import { useMemo, useState } from 'react';
import { History, Scale, Send, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useActiveGroup } from '@/context/GroupContext';
import { useGroupMembers } from '@/hooks/useGroups';
import { useExpenses } from '@/hooks/useExpenses';
import { useSettlements } from '@/hooks/useSettlements';
import {
  buildRelationshipLedger,
  calculatePairwiseBalances,
  type PairwiseBalance,
} from '@/lib/balances';
import { formatEGP } from '@/lib/money';
import { Avatar, Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui';
import { RelationshipLedgerModal } from '@/components/balances/RelationshipLedgerModal';
import { SettlementFormModal } from '@/components/settlements/SettlementFormModal';
import { cn } from '@/lib/cn';

export function BalancesPage() {
  const { user } = useAuth();
  const { activeGroup } = useActiveGroup();
  const { data: members = [], isLoading: membersLoading } = useGroupMembers(activeGroup?.id ?? null);
  const { data: expenses = [], isLoading: expensesLoading } = useExpenses(activeGroup?.id ?? null);
  const { data: settlements = [], isLoading: settlementsLoading } = useSettlements(
    activeGroup?.id ?? null
  );

  const [ledgerPeer, setLedgerPeer] = useState<PairwiseBalance | null>(null);
  const [settleTarget, setSettleTarget] = useState<{ userId: string; amountPiasters: number } | null>(
    null
  );

  const balances = useMemo(() => {
    if (!user) return [];
    return calculatePairwiseBalances(
      user.id,
      expenses,
      settlements,
      members.map((m) => m.user_id)
    );
  }, [user, expenses, settlements, members]);

  const owedToMe = balances.reduce((s, b) => (b.netPiasters > 0 ? s + b.netPiasters : s), 0);
  const iOwe = balances.reduce((s, b) => (b.netPiasters < 0 ? s + Math.abs(b.netPiasters) : s), 0);
  const netTotal = owedToMe - iOwe;

  const getMember = (id: string) => members.find((m) => m.user_id === id);

  const ledgerEntries = useMemo(() => {
    if (!user || !ledgerPeer) return [];
    return buildRelationshipLedger(user.id, ledgerPeer.otherUserId, expenses, settlements);
  }, [user, ledgerPeer, expenses, settlements]);

  const isLoading = membersLoading || expensesLoading || settlementsLoading;

  if (!activeGroup) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="اختر أو أنشئ مجموعة سكن أولاً"
        description="ستظهر هنا الأرصدة الصافية بينك وبين كل عضو في المجموعة."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">الأرصدة الشخصية</h1>
          <p className="text-sm text-slate-500">
            صافي العلاقة المالية بينك وبين كل عضو بشكل مستقل مع دمج الديون المتقابلة.
          </p>
        </div>
        <Button
          leftIcon={<Send className="h-4 w-4" />}
          onClick={() => setSettleTarget({ userId: '', amountPiasters: 0 })}
          disabled={members.filter((m) => m.is_active && m.user_id !== user?.id).length === 0}
        >
          تسجيل دفعة
        </Button>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 border-emerald-200 bg-emerald-50/40">
          <p className="text-xs font-medium text-emerald-800">لك عند الآخرين</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700 ltr-num">
            {formatEGP(owedToMe, { fromPiasters: true })}
          </p>
        </Card>
        <Card className="p-4 border-red-200 bg-red-50/40">
          <p className="text-xs font-medium text-red-800">عليك للآخرين</p>
          <p className="mt-1 text-2xl font-bold text-red-700 ltr-num">
            {formatEGP(iOwe, { fromPiasters: true })}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">صافي وضعك المالي</p>
          <p
            className={cn(
              'mt-1 text-2xl font-bold ltr-num',
              netTotal > 0 ? 'text-emerald-700' : netTotal < 0 ? 'text-red-700' : 'text-slate-700'
            )}
          >
            {formatEGP(netTotal, { fromPiasters: true, showSign: true })}
          </p>
        </Card>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : balances.length === 0 ? (
        <EmptyState
          icon={<Scale className="h-6 w-6" />}
          title="لا يوجد أعضاء آخرون بعد"
          description="شارك رمز الدعوة الخاص بالمجموعة مع زملائك في السكن لبدء تقسيم المصروفات."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {balances.map((b) => {
            const peer = getMember(b.otherUserId);
            const peerName = peer?.profile?.full_name ?? 'عضو';
            const net = b.netPiasters;
            const hasPending =
              b.pendingIPaidOtherPiasters > 0 || b.pendingOtherPaidMePiasters > 0;

            return (
              <Card key={b.otherUserId} className="p-5 flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={peerName} src={peer?.profile?.avatar_url} size="lg" />
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900 truncate">{peerName}</h3>
                      <p
                        className={cn(
                          'text-xs font-medium mt-0.5',
                          net > 0
                            ? 'text-emerald-700'
                            : net < 0
                              ? 'text-red-700'
                              : 'text-slate-500'
                        )}
                      >
                        {net > 0
                          ? `يدين لك بمبلغ`
                          : net < 0
                            ? `أنت تدين له بمبلغ`
                            : 'متساويان — لا توجد مستحقات'}
                      </p>
                      {peer && !peer.is_active && (
                        <Badge variant="neutral" className="mt-1">
                          عضو سابق
                        </Badge>
                      )}
                    </div>
                  </div>
                  <p
                    className={cn(
                      'text-xl font-bold ltr-num shrink-0',
                      net > 0 ? 'text-emerald-700' : net < 0 ? 'text-red-700' : 'text-slate-500'
                    )}
                  >
                    {formatEGP(Math.abs(net), { fromPiasters: true })}
                  </p>
                </div>

                {hasPending && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                    توجد دفعات معلّقة بانتظار التأكيد (لا تؤثر على الرصيد حتى تُؤكَّد).
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<History className="h-4 w-4" />}
                    onClick={() => setLedgerPeer(b)}
                  >
                    كشف المعاملات
                  </Button>
                  {net < 0 && peer?.is_active && (
                    <Button
                      size="sm"
                      leftIcon={<Send className="h-4 w-4" />}
                      onClick={() =>
                        setSettleTarget({
                          userId: b.otherUserId,
                          amountPiasters: Math.abs(net),
                        })
                      }
                    >
                      سداد المبلغ
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <RelationshipLedgerModal
        open={Boolean(ledgerPeer)}
        onClose={() => setLedgerPeer(null)}
        otherProfile={ledgerPeer ? getMember(ledgerPeer.otherUserId)?.profile : undefined}
        otherName={ledgerPeer ? getMember(ledgerPeer.otherUserId)?.profile?.full_name ?? 'عضو' : ''}
        balance={ledgerPeer}
        entries={ledgerEntries}
        onRecordPayment={() => {
          if (!ledgerPeer) return;
          const peerId = ledgerPeer.otherUserId;
          const amt = Math.abs(ledgerPeer.netPiasters);
          setLedgerPeer(null);
          setSettleTarget({ userId: peerId, amountPiasters: amt });
        }}
      />

      <SettlementFormModal
        open={Boolean(settleTarget)}
        onClose={() => setSettleTarget(null)}
        groupId={activeGroup.id}
        members={members}
        initialToUserId={settleTarget?.userId || undefined}
        suggestedAmountPiasters={settleTarget?.amountPiasters}
      />
    </div>
  );
}
