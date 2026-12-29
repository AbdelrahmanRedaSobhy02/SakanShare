import type {
  ExpenseCategory,
  GroupRole,
  PaymentMethod,
  SettlementStatus,
  SplitType,
} from '@/i18n/ar';

export interface Profile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  currency: string;
  invite_code: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface GroupMember {
  group_id: string;
  user_id: string;
  role: GroupRole;
  is_active: boolean;
  joined_at: string;
  left_at: string | null;
  profile?: Profile;
}

export interface ExpenseParticipant {
  expense_id: string;
  group_id: string;
  user_id: string;
  share_amount: number | string;
  created_at: string;
  profile?: Profile;
}

export interface Expense {
  id: string;
  group_id: string;
  paid_by: string;
  title: string;
  description: string | null;
  amount: number | string;
  category: ExpenseCategory;
  split_type: SplitType;
  expense_date: string;
  receipt_path: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  payer?: Profile;
  participants?: ExpenseParticipant[];
}

export interface Settlement {
  id: string;
  group_id: string;
  from_user_id: string;
  to_user_id: string;
  amount: number | string;
  payment_method: PaymentMethod;
  payment_date: string;
  note: string | null;
  status: SettlementStatus;
  confirmed_at: string | null;
  confirmed_by: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  from_profile?: Profile;
  to_profile?: Profile;
}

export interface GroupBalanceRow {
  user_id: string;
  other_user_id: string;
  gross_other_owes_user: number | string;
  gross_user_owes_other: number | string;
  confirmed_other_paid_user: number | string;
  confirmed_user_paid_other: number | string;
  net_amount: number | string;
}

export interface ParticipantShareInput {
  user_id: string;
  share_amount: number;
}
