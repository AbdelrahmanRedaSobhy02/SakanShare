import { toPiasters } from './money';
import type { Expense, Settlement } from '@/types/database';

/**
 * Pairwise balance between `currentUserId` and `otherUserId`.
 * All internal values are integer piasters.
 *
 * Sign convention:
 *  - netPiasters > 0  => otherUser OWES currentUser (لك عنده)
 *  - netPiasters < 0  => currentUser OWES otherUser (عليك له)
 *  - netPiasters === 0 => settled (لا توجد مستحقات)
 */
export interface PairwiseBalance {
  otherUserId: string;
  grossOtherOwesMePiasters: number;
  grossIOweOtherPiasters: number;
  confirmedOtherPaidMePiasters: number;
  confirmedIPaidOtherPiasters: number;
  pendingOtherPaidMePiasters: number;
  pendingIPaidOtherPiasters: number;
  netPiasters: number;
}

export interface LedgerEntry {
  id: string;
  kind: 'expense' | 'settlement';
  date: string;
  createdAt: string;
  title: string;
  categoryOrMethod: string;
  /** Positive means otherUser's debt TO currentUser increased (or I repaid my debt). */
  impactOnNetPiasters: number;
  /** True only for non-confirmed settlements (shown in history with 0 balance impact). */
  isPendingOrInactive: boolean;
  settlementStatus?: Settlement['status'];
  expenseId?: string;
  settlementId?: string;
  amountPiasters: number;
  directionLabel: string;
}

export interface DashboardMetrics {
  totalGroupExpensesPiasters: number;
  totalPaidByMePiasters: number;
  myOwnConsumptionPiasters: number;
  owedToMePiasters: number;
  iOwePiasters: number;
  netPositionPiasters: number;
  pendingConfirmationsForMe: number;
}

/**
 * Pure client-side pairwise balance computation (mirrors PostgreSQL get_group_balances).
 * Useful for unit testing, cross-checking server balances, and instant previews.
 */
export function calculatePairwiseBalances(
  currentUserId: string,
  expenses: Expense[],
  settlements: Settlement[],
  knownMemberIds: string[] = []
): PairwiseBalance[] {
  const map = new Map<string, PairwiseBalance>();

  const ensurePeer = (peerId: string): PairwiseBalance => {
    let entry = map.get(peerId);
    if (!entry) {
      entry = {
        otherUserId: peerId,
        grossOtherOwesMePiasters: 0,
        grossIOweOtherPiasters: 0,
        confirmedOtherPaidMePiasters: 0,
        confirmedIPaidOtherPiasters: 0,
        pendingOtherPaidMePiasters: 0,
        pendingIPaidOtherPiasters: 0,
        netPiasters: 0,
      };
      map.set(peerId, entry);
    }
    return entry;
  };

  for (const id of knownMemberIds) {
    if (id !== currentUserId) ensurePeer(id);
  }

  for (const expense of expenses) {
    if (expense.deleted_at) continue;
    const participants = expense.participants ?? [];
    for (const part of participants) {
      // CRITICAL RULE: The payer never owes themselves anything.
      if (part.user_id === expense.paid_by) continue;

      const share = toPiasters(part.share_amount);
      if (expense.paid_by === currentUserId) {
        ensurePeer(part.user_id).grossOtherOwesMePiasters += share;
      } else if (part.user_id === currentUserId) {
        ensurePeer(expense.paid_by).grossIOweOtherPiasters += share;
      }
    }
  }

  for (const settlement of settlements) {
    const amount = toPiasters(settlement.amount);
    if (settlement.to_user_id === currentUserId) {
      const peer = ensurePeer(settlement.from_user_id);
      if (settlement.status === 'confirmed') peer.confirmedOtherPaidMePiasters += amount;
      else if (settlement.status === 'pending') peer.pendingOtherPaidMePiasters += amount;
    } else if (settlement.from_user_id === currentUserId) {
      const peer = ensurePeer(settlement.to_user_id);
      if (settlement.status === 'confirmed') peer.confirmedIPaidOtherPiasters += amount;
      else if (settlement.status === 'pending') peer.pendingIPaidOtherPiasters += amount;
    }
  }

  const results = Array.from(map.values()).map((entry) => ({
    ...entry,
    netPiasters:
      entry.grossOtherOwesMePiasters -
      entry.confirmedOtherPaidMePiasters -
      (entry.grossIOweOtherPiasters - entry.confirmedIPaidOtherPiasters),
  }));

  results.sort((a, b) => Math.abs(b.netPiasters) - Math.abs(a.netPiasters));
  return results;
}

/**
 * Build the chronological transaction history behind a balance between two users.
 */
export function buildRelationshipLedger(
  currentUserId: string,
  otherUserId: string,
  expenses: Expense[],
  settlements: Settlement[]
): LedgerEntry[] {
  const entries: LedgerEntry[] = [];

  for (const expense of expenses) {
    if (expense.deleted_at) continue;
    const participants = expense.participants ?? [];

    if (expense.paid_by === currentUserId) {
      const otherShare = participants.find(
        (p) => p.user_id === otherUserId && p.user_id !== expense.paid_by
      );
      if (otherShare) {
        const sharePiasters = toPiasters(otherShare.share_amount);
        entries.push({
          id: `exp-${expense.id}`,
          kind: 'expense',
          date: expense.expense_date,
          createdAt: expense.created_at,
          title: expense.title,
          categoryOrMethod: expense.category,
          impactOnNetPiasters: sharePiasters,
          isPendingOrInactive: false,
          expenseId: expense.id,
          amountPiasters: sharePiasters,
          directionLabel: 'دفعت أنت حصته',
        });
      }
    } else if (expense.paid_by === otherUserId) {
      const myShare = participants.find(
        (p) => p.user_id === currentUserId && p.user_id !== expense.paid_by
      );
      if (myShare) {
        const sharePiasters = toPiasters(myShare.share_amount);
        entries.push({
          id: `exp-${expense.id}`,
          kind: 'expense',
          date: expense.expense_date,
          createdAt: expense.created_at,
          title: expense.title,
          categoryOrMethod: expense.category,
          impactOnNetPiasters: -sharePiasters,
          isPendingOrInactive: false,
          expenseId: expense.id,
          amountPiasters: sharePiasters,
          directionLabel: 'دفع هو حصتك',
        });
      }
    }
  }

  for (const s of settlements) {
    const isBetweenPair =
      (s.from_user_id === currentUserId && s.to_user_id === otherUserId) ||
      (s.from_user_id === otherUserId && s.to_user_id === currentUserId);
    if (!isBetweenPair) continue;

    const amountPiasters = toPiasters(s.amount);
    const otherPaidMe = s.to_user_id === currentUserId;
    const isConfirmed = s.status === 'confirmed';

    entries.push({
      id: `set-${s.id}`,
      kind: 'settlement',
      date: s.payment_date,
      createdAt: s.created_at,
      title: s.note?.trim() || (otherPaidMe ? 'دفعة مستلمة من الطرف الآخر' : 'دفعة مرسلة منك'),
      categoryOrMethod: s.payment_method,
      impactOnNetPiasters: isConfirmed ? (otherPaidMe ? -amountPiasters : amountPiasters) : 0,
      isPendingOrInactive: !isConfirmed,
      settlementStatus: s.status,
      settlementId: s.id,
      amountPiasters,
      directionLabel: otherPaidMe ? 'دفعة إليك' : 'دفعة منك',
    });
  }

  entries.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt.localeCompare(a.createdAt);
  });

  return entries;
}

/**
 * Compute all top-level dashboard KPI metrics in integer piasters.
 */
export function computeDashboardMetrics(
  currentUserId: string,
  expenses: Expense[],
  settlements: Settlement[],
  balances: PairwiseBalance[]
): DashboardMetrics {
  let totalGroupExpensesPiasters = 0;
  let totalPaidByMePiasters = 0;
  let myOwnConsumptionPiasters = 0;

  for (const expense of expenses) {
    if (expense.deleted_at) continue;
    const amount = toPiasters(expense.amount);
    totalGroupExpensesPiasters += amount;
    if (expense.paid_by === currentUserId) {
      totalPaidByMePiasters += amount;
    }
    const myShare = expense.participants?.find((p) => p.user_id === currentUserId);
    if (myShare) {
      myOwnConsumptionPiasters += toPiasters(myShare.share_amount);
    }
  }

  let owedToMePiasters = 0;
  let iOwePiasters = 0;
  for (const b of balances) {
    if (b.netPiasters > 0) owedToMePiasters += b.netPiasters;
    else if (b.netPiasters < 0) iOwePiasters += Math.abs(b.netPiasters);
  }

  const pendingConfirmationsForMe = settlements.filter(
    (s) => s.to_user_id === currentUserId && s.status === 'pending'
  ).length;

  return {
    totalGroupExpensesPiasters,
    totalPaidByMePiasters,
    myOwnConsumptionPiasters,
    owedToMePiasters,
    iOwePiasters,
    netPositionPiasters: owedToMePiasters - iOwePiasters,
    pendingConfirmationsForMe,
  };
}
