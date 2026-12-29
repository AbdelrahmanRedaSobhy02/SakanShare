import { describe, expect, it } from 'vitest';
import {
  buildRelationshipLedger,
  calculatePairwiseBalances,
  computeDashboardMetrics,
} from '@/lib/balances';
import type { Expense, Settlement } from '@/types/database';

function makeExpense(
  id: string,
  paidBy: string,
  amount: string,
  shares: Array<[string, string]>,
  options?: { deletedAt?: string | null; date?: string; title?: string }
): Expense {
  return {
    id,
    group_id: 'g1',
    paid_by: paidBy,
    title: options?.title ?? `Expense ${id}`,
    description: null,
    amount,
    category: 'internet',
    split_type: 'equal',
    expense_date: options?.date ?? '2026-12-01',
    receipt_path: null,
    deleted_at: options?.deletedAt ?? null,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    participants: shares.map(([userId, share]) => ({
      expense_id: id,
      group_id: 'g1',
      user_id: userId,
      share_amount: share,
      created_at: '2026-12-01T10:00:00Z',
    })),
  };
}

function makeSettlement(
  id: string,
  from: string,
  to: string,
  amount: string,
  status: Settlement['status'],
  method: Settlement['payment_method'] = 'instapay'
): Settlement {
  return {
    id,
    group_id: 'g1',
    from_user_id: from,
    to_user_id: to,
    amount,
    payment_method: method,
    payment_date: '2026-12-10',
    note: null,
    status,
    confirmed_at: status === 'confirmed' ? '2026-12-10T12:00:00Z' : null,
    confirmed_by: status === 'confirmed' ? to : null,
    rejection_reason: null,
    created_at: '2026-12-10T11:00:00Z',
    updated_at: '2026-12-10T12:00:00Z',
  };
}

describe('pairwise balances & netting logic', () => {
  it('Example A: Omar pays 600 EGP for Ahmed, Mohamed, Ali (Omar excluded)', () => {
    const expenses = [
      makeExpense('e1', 'omar', '600.00', [
        ['ahmed', '200.00'],
        ['mohamed', '200.00'],
        ['ali', '200.00'],
      ]),
    ];

    const omarBalances = calculatePairwiseBalances('omar', expenses, [], [
      'omar',
      'ahmed',
      'mohamed',
      'ali',
    ]);

    expect(omarBalances.find((b) => b.otherUserId === 'ahmed')?.netPiasters).toBe(20000);
    expect(omarBalances.find((b) => b.otherUserId === 'mohamed')?.netPiasters).toBe(20000);
    expect(omarBalances.find((b) => b.otherUserId === 'ali')?.netPiasters).toBe(20000);

    const metrics = computeDashboardMetrics('omar', expenses, [], omarBalances);
    expect(metrics.totalGroupExpensesPiasters).toBe(60000);
    expect(metrics.totalPaidByMePiasters).toBe(60000);
    expect(metrics.myOwnConsumptionPiasters).toBe(0);
    expect(metrics.owedToMePiasters).toBe(60000);
    expect(metrics.iOwePiasters).toBe(0);
  });

  it('Example B: Omar pays 600 EGP and includes himself — own share is NEVER a debt', () => {
    const expenses = [
      makeExpense('e1', 'omar', '600.00', [
        ['omar', '150.00'],
        ['ahmed', '150.00'],
        ['mohamed', '150.00'],
        ['ali', '150.00'],
      ]),
    ];

    const omarBalances = calculatePairwiseBalances('omar', expenses, []);
    expect(omarBalances.find((b) => b.otherUserId === 'omar')).toBeUndefined();
    expect(omarBalances.find((b) => b.otherUserId === 'ahmed')?.netPiasters).toBe(15000);

    const metrics = computeDashboardMetrics('omar', expenses, [], omarBalances);
    expect(metrics.totalPaidByMePiasters).toBe(60000);
    expect(metrics.myOwnConsumptionPiasters).toBe(15000);
    expect(metrics.owedToMePiasters).toBe(45000); // NOT 60000!
    expect(metrics.iOwePiasters).toBe(0);
  });

  it('Example C: Omar pays 600 EGP for himself only — creates zero debts', () => {
    const expenses = [makeExpense('e1', 'omar', '600.00', [['omar', '600.00']])];
    const balances = calculatePairwiseBalances('omar', expenses, [], ['omar', 'ahmed']);
    expect(balances.find((b) => b.otherUserId === 'ahmed')?.netPiasters).toBe(0);
    const metrics = computeDashboardMetrics('omar', expenses, [], balances);
    expect(metrics.owedToMePiasters).toBe(0);
    expect(metrics.iOwePiasters).toBe(0);
  });

  it('Example D: Opposite debts net correctly + pending settlement is ignored', () => {
    const expenses = [
      makeExpense('e1', 'omar', '600.00', [
        ['ahmed', '200.00'],
        ['mohamed', '200.00'],
        ['ali', '200.00'],
      ]),
      makeExpense('e2', 'ahmed', '500.00', [
        ['omar', '250.00'],
        ['ahmed', '250.00'],
      ]),
    ];

    // Before any settlement: Omar owes Ahmed 50 EGP (250 - 200)
    const pendingOnly = [makeSettlement('s1', 'omar', 'ahmed', '30.00', 'pending', 'instapay')];
    const bPending = calculatePairwiseBalances('omar', expenses, pendingOnly);
    const ahmedPending = bPending.find((b) => b.otherUserId === 'ahmed')!;
    expect(ahmedPending.netPiasters).toBe(-5000); // Pending does NOT reduce debt!
    expect(ahmedPending.pendingIPaidOtherPiasters).toBe(3000);

    // Rejected/cancelled settlements also do NOT affect balance
    const rejected = [makeSettlement('s2', 'omar', 'ahmed', '50.00', 'rejected', 'cash')];
    expect(
      calculatePairwiseBalances('omar', expenses, rejected).find((b) => b.otherUserId === 'ahmed')
        ?.netPiasters
    ).toBe(-5000);

    // Once confirmed: Omar owes Ahmed 20 EGP (50 - 30)
    const confirmed = [makeSettlement('s1', 'omar', 'ahmed', '30.00', 'confirmed', 'instapay')];
    const bConfirmed = calculatePairwiseBalances('omar', expenses, confirmed);
    expect(bConfirmed.find((b) => b.otherUserId === 'ahmed')?.netPiasters).toBe(-2000);

    // Symmetric check from Ahmed's perspective: Ahmed is owed +20 EGP by Omar
    const ahmedView = calculatePairwiseBalances('ahmed', expenses, confirmed);
    expect(ahmedView.find((b) => b.otherUserId === 'omar')?.netPiasters).toBe(2000);
  });

  it('ignores soft-deleted expenses and keeps third-party relationships separate', () => {
    const expenses = [
      makeExpense('e1', 'omar', '300.00', [['ahmed', '300.00']]),
      makeExpense('e2', 'omar', '900.00', [['ahmed', '900.00']], {
        deletedAt: '2026-12-05T10:00:00Z',
      }),
      // Ahmed paid for Ali — must NOT affect Omar's balance
      makeExpense('e3', 'ahmed', '400.00', [['ali', '400.00']]),
    ];

    const omarBalances = calculatePairwiseBalances('omar', expenses, [], ['omar', 'ahmed', 'ali']);
    expect(omarBalances.find((b) => b.otherUserId === 'ahmed')?.netPiasters).toBe(30000);
    expect(omarBalances.find((b) => b.otherUserId === 'ali')?.netPiasters).toBe(0);
  });

  it('builds accurate pairwise ledger history including pending note', () => {
    const expenses = [
      makeExpense('e1', 'omar', '200.00', [['ahmed', '200.00']], {
        date: '2026-12-01',
        title: 'إنترنت',
      }),
      makeExpense('e2', 'ahmed', '500.00', [
        ['omar', '250.00'],
        ['ahmed', '250.00'],
      ], { date: '2026-12-03', title: 'كهرباء' }),
    ];
    const settlements = [
      makeSettlement('s1', 'omar', 'ahmed', '30.00', 'pending', 'cash'),
      makeSettlement('s2', 'omar', 'ahmed', '20.00', 'confirmed', 'instapay'),
    ];

    const ledger = buildRelationshipLedger('omar', 'ahmed', expenses, settlements);
    expect(ledger).toHaveLength(4);
    const totalNetFromLedger = ledger.reduce((sum, item) => sum + item.impactOnNetPiasters, 0);
    expect(totalNetFromLedger).toBe(-3000); // +200 - 250 + 20 (confirmed) + 0 (pending) = -30
  });
});
