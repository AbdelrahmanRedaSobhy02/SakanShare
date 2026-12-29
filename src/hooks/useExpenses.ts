import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import type { Expense, ExpenseParticipant, ParticipantShareInput } from '@/types/database';
import type { ExpenseCategory, SplitType } from '@/i18n/ar';

export const ALLOWED_RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_RECEIPT_SIZE = 5 * 1024 * 1024; // 5 MB

function validateReceiptFile(file: File) {
  if (!ALLOWED_RECEIPT_TYPES.includes(file.type)) {
    throw new Error('يُسمح فقط برفع صور الإيصالات بصيغة JPEG أو PNG أو WebP.');
  }
  if (file.size > MAX_RECEIPT_SIZE) {
    throw new Error('حجم صورة الإيصال يجب ألا يتجاوز 5 ميجابايت.');
  }
}

async function uploadReceiptFile(groupId: string, expenseId: string, file: File): Promise<string> {
  validateReceiptFile(file);
  const ext = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
  const path = `${groupId}/${expenseId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from('receipts')
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return path;
}

export function useExpenses(groupId: string | null) {
  const { user, isConfigured } = useAuth();

  return useQuery({
    queryKey: ['expenses', groupId],
    enabled: Boolean(user && groupId && isConfigured),
    queryFn: async (): Promise<Expense[]> => {
      const { data, error } = await supabase
        .from('expenses')
        .select(
          `
          id, group_id, paid_by, title, description, amount, category, split_type,
          expense_date, receipt_path, deleted_at, created_at, updated_at,
          participants:expense_participants(
            expense_id, group_id, user_id, share_amount, created_at
          )
        `
        )
        .eq('group_id', groupId!)
        .is('deleted_at', null)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;

      return (data ?? []).map((row) => ({
        ...(row as unknown as Expense),
        participants: ((row.participants ?? []) as Array<Record<string, unknown>>).map((p) => ({
          ...(p as unknown as ExpenseParticipant),
        })),
      }));
    },
  });
}

export interface CreateExpenseInput {
  groupId: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  splitType: SplitType;
  expenseDate: string;
  description?: string;
  participants: ParticipantShareInput[];
  receiptFile?: File | null;
}

export function useCreateExpense() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateExpenseInput): Promise<string> => {
      const expenseId = crypto.randomUUID();
      let uploadedPath: string | null = null;

      if (input.receiptFile) {
        uploadedPath = await uploadReceiptFile(input.groupId, expenseId, input.receiptFile);
      }

      try {
        const { data, error } = await supabase.rpc('create_expense_with_participants', {
          p_group_id: input.groupId,
          p_title: input.title.trim(),
          p_amount: input.amount,
          p_category: input.category,
          p_split_type: input.splitType,
          p_expense_date: input.expenseDate,
          p_participants: input.participants,
          p_description: input.description?.trim() || null,
          p_receipt_path: uploadedPath,
          p_expense_id: expenseId,
        });
        if (error) throw error;
        return data as string;
      } catch (err) {
        // Clean up uploaded receipt if atomic DB transaction failed
        if (uploadedPath) {
          await supabase.storage.from('receipts').remove([uploadedPath]);
        }
        throw err;
      }
    },
    onSuccess: (_id, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['expenses', vars.groupId] });
      void queryClient.invalidateQueries({ queryKey: ['group-balances', vars.groupId] });
    },
  });
}

export interface UpdateExpenseInput {
  expenseId: string;
  groupId: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  splitType: SplitType;
  expenseDate: string;
  description?: string;
  participants: ParticipantShareInput[];
  receiptFile?: File | null;
  clearReceipt?: boolean;
}

export function useUpdateExpense() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateExpenseInput): Promise<string> => {
      let uploadedPath: string | null = null;
      if (input.receiptFile) {
        uploadedPath = await uploadReceiptFile(input.groupId, input.expenseId, input.receiptFile);
      }

      try {
        const { data, error } = await supabase.rpc('update_expense_with_participants', {
          p_expense_id: input.expenseId,
          p_title: input.title.trim(),
          p_amount: input.amount,
          p_category: input.category,
          p_split_type: input.splitType,
          p_expense_date: input.expenseDate,
          p_participants: input.participants,
          p_description: input.description?.trim() || null,
          p_receipt_path: uploadedPath,
          p_clear_receipt: Boolean(input.clearReceipt),
        });
        if (error) throw error;
        return data as string;
      } catch (err) {
        if (uploadedPath) {
          await supabase.storage.from('receipts').remove([uploadedPath]);
        }
        throw err;
      }
    },
    onSuccess: (_id, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['expenses', vars.groupId] });
      void queryClient.invalidateQueries({ queryKey: ['group-balances', vars.groupId] });
    },
  });
}

export function useSoftDeleteExpense() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { expenseId: string; groupId: string }): Promise<void> => {
      const { error } = await supabase.rpc('soft_delete_expense', {
        p_expense_id: input.expenseId,
      });
      if (error) throw error;
    },
    onSuccess: (_res, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['expenses', vars.groupId] });
      void queryClient.invalidateQueries({ queryKey: ['group-balances', vars.groupId] });
    },
  });
}
