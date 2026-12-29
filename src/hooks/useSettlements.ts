import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import type { GroupBalanceRow, Settlement } from '@/types/database';
import type { PaymentMethod } from '@/i18n/ar';

export function useSettlements(groupId: string | null) {
  const { user, isConfigured } = useAuth();

  return useQuery({
    queryKey: ['settlements', groupId],
    enabled: Boolean(user && groupId && isConfigured),
    queryFn: async (): Promise<Settlement[]> => {
      const { data, error } = await supabase
        .from('settlements')
        .select('*')
        .eq('group_id', groupId!)
        .order('payment_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as Settlement[];
    },
  });
}

export function useServerBalances(groupId: string | null) {
  const { user, isConfigured } = useAuth();

  return useQuery({
    queryKey: ['group-balances', groupId, user?.id],
    enabled: Boolean(user && groupId && isConfigured),
    queryFn: async (): Promise<GroupBalanceRow[]> => {
      const { data, error } = await supabase.rpc('get_group_balances', {
        p_group_id: groupId!,
      });
      if (error) throw error;
      return (data ?? []) as GroupBalanceRow[];
    },
  });
}

export interface RecordSettlementInput {
  groupId: string;
  toUserId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentDate: string;
  note?: string;
}

export function useRecordSettlement() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (input: RecordSettlementInput): Promise<Settlement> => {
      if (!user) throw new Error('يجب تسجيل الدخول أولاً.');
      const { data, error } = await supabase
        .from('settlements')
        .insert({
          group_id: input.groupId,
          from_user_id: user.id,
          to_user_id: input.toUserId,
          amount: input.amount,
          payment_method: input.paymentMethod,
          payment_date: input.paymentDate,
          note: input.note?.trim() || null,
          status: 'pending',
        })
        .select('*')
        .single();
      if (error) throw error;
      return data as Settlement;
    },
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['settlements', vars.groupId] });
      void queryClient.invalidateQueries({ queryKey: ['group-balances', vars.groupId] });
    },
  });
}

export function useConfirmSettlement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { settlementId: string; groupId: string }): Promise<Settlement> => {
      const { data, error } = await supabase.rpc('confirm_settlement', {
        p_settlement_id: input.settlementId,
      });
      if (error) throw error;
      return data as Settlement;
    },
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['settlements', vars.groupId] });
      void queryClient.invalidateQueries({ queryKey: ['group-balances', vars.groupId] });
    },
  });
}

export function useRejectSettlement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      settlementId: string;
      groupId: string;
      reason?: string;
    }): Promise<Settlement> => {
      const { data, error } = await supabase.rpc('reject_settlement', {
        p_settlement_id: input.settlementId,
        p_reason: input.reason?.trim() || null,
      });
      if (error) throw error;
      return data as Settlement;
    },
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['settlements', vars.groupId] });
      void queryClient.invalidateQueries({ queryKey: ['group-balances', vars.groupId] });
    },
  });
}

export function useCancelSettlement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { settlementId: string; groupId: string }): Promise<Settlement> => {
      const { data, error } = await supabase.rpc('cancel_settlement', {
        p_settlement_id: input.settlementId,
      });
      if (error) throw error;
      return data as Settlement;
    },
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['settlements', vars.groupId] });
      void queryClient.invalidateQueries({ queryKey: ['group-balances', vars.groupId] });
    },
  });
}
