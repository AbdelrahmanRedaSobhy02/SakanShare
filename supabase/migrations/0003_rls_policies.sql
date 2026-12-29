-- ============================================================================
-- SakanShare Migration 0003: Row Level Security (RLS) Policies & Grants
-- ============================================================================
-- Security checklist applied:
--  - RLS enabled on every table in `public`
--  - Explicit `TO authenticated` (never deprecated auth.role())
--  - `(SELECT auth.uid())` wrapped for Postgres initPlan caching
--  - `USING` + `WITH CHECK` on every UPDATE policy
--  - No unguarded `TO authenticated USING (true)` policies
--  - No direct client inserts to expense_participants (enforced via atomic RPCs)

-- Minimal explicit grants for Supabase Data API
GRANT USAGE ON SCHEMA public TO authenticated;

REVOKE ALL ON public.profiles, public.groups, public.group_members,
  public.expenses, public.expense_participants, public.settlements
  FROM PUBLIC, anon;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.groups TO authenticated;
GRANT SELECT, UPDATE ON public.group_members TO authenticated;
GRANT SELECT, UPDATE ON public.expenses TO authenticated;
GRANT SELECT ON public.expense_participants TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.settlements TO authenticated;

-- Enable RLS on all 6 core tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- profiles
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_self_or_roommate" ON public.profiles;
CREATE POLICY "profiles_select_self_or_roommate"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR private.shares_group_with(id)
  );

DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;
CREATE POLICY "profiles_update_self"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- ----------------------------------------------------------------------------
-- groups
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "groups_select_members" ON public.groups;
CREATE POLICY "groups_select_members"
  ON public.groups FOR SELECT
  TO authenticated
  USING (private.is_group_member(id));

-- INSERT is handled exclusively through public.create_group() RPC.

DROP POLICY IF EXISTS "groups_update_admins" ON public.groups;
CREATE POLICY "groups_update_admins"
  ON public.groups FOR UPDATE
  TO authenticated
  USING (private.is_group_admin(id))
  WITH CHECK (private.is_group_admin(id));

DROP POLICY IF EXISTS "groups_delete_owner" ON public.groups;
CREATE POLICY "groups_delete_owner"
  ON public.groups FOR DELETE
  TO authenticated
  USING (private.is_group_owner(id));

-- ----------------------------------------------------------------------------
-- group_members
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "group_members_select_members" ON public.group_members;
CREATE POLICY "group_members_select_members"
  ON public.group_members FOR SELECT
  TO authenticated
  USING (private.is_group_member(group_id));

-- INSERT is handled exclusively through create_group() / join_group_by_invite_code().

DROP POLICY IF EXISTS "group_members_update_admin" ON public.group_members;
CREATE POLICY "group_members_update_admin"
  ON public.group_members FOR UPDATE
  TO authenticated
  USING (private.is_group_admin(group_id))
  WITH CHECK (private.is_group_admin(group_id));

-- ----------------------------------------------------------------------------
-- expenses
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "expenses_select_members" ON public.expenses;
CREATE POLICY "expenses_select_members"
  ON public.expenses FOR SELECT
  TO authenticated
  USING (private.is_group_member(group_id));

-- INSERT is handled exclusively through create_expense_with_participants() RPC
-- so expense header + participants are always written atomically.

DROP POLICY IF EXISTS "expenses_update_payer_or_admin" ON public.expenses;
CREATE POLICY "expenses_update_payer_or_admin"
  ON public.expenses FOR UPDATE
  TO authenticated
  USING (
    private.is_group_member(group_id)
    AND (paid_by = (SELECT auth.uid()) OR private.is_group_admin(group_id))
  )
  WITH CHECK (
    private.is_group_member(group_id)
    AND (paid_by = (SELECT auth.uid()) OR private.is_group_admin(group_id))
  );

-- ----------------------------------------------------------------------------
-- expense_participants
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "expense_participants_select_members" ON public.expense_participants;
CREATE POLICY "expense_participants_select_members"
  ON public.expense_participants FOR SELECT
  TO authenticated
  USING (private.is_group_member(group_id));

-- All INSERT/UPDATE/DELETE go through create/update_expense_with_participants() RPCs.

-- ----------------------------------------------------------------------------
-- settlements
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "settlements_select_members" ON public.settlements;
CREATE POLICY "settlements_select_members"
  ON public.settlements FOR SELECT
  TO authenticated
  USING (private.is_group_member(group_id));

DROP POLICY IF EXISTS "settlements_insert_sender_pending" ON public.settlements;
CREATE POLICY "settlements_insert_sender_pending"
  ON public.settlements FOR INSERT
  TO authenticated
  WITH CHECK (
    private.is_group_member(group_id)
    AND from_user_id = (SELECT auth.uid())
    AND from_user_id <> to_user_id
    AND status = 'pending'
    AND confirmed_at IS NULL
    AND confirmed_by IS NULL
    AND EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = settlements.group_id
        AND gm.user_id = settlements.to_user_id
        AND gm.is_active = true
    )
  );

-- Trigger enforce_settlement_state_machine() guarantees exact transition ownership.
DROP POLICY IF EXISTS "settlements_update_participants_pending" ON public.settlements;
CREATE POLICY "settlements_update_participants_pending"
  ON public.settlements FOR UPDATE
  TO authenticated
  USING (
    private.is_group_member(group_id)
    AND status = 'pending'
    AND (from_user_id = (SELECT auth.uid()) OR to_user_id = (SELECT auth.uid()))
  )
  WITH CHECK (
    private.is_group_member(group_id)
    AND (
      (status IN ('confirmed', 'rejected') AND to_user_id = (SELECT auth.uid()))
      OR (status = 'cancelled' AND from_user_id = (SELECT auth.uid()))
    )
  );
