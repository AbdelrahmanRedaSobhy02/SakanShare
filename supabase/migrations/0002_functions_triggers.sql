-- ============================================================================
-- SakanShare Migration 0002: Security Helpers, Integrity Triggers, RPCs & Views
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Generic updated_at trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_groups_updated_at ON public.groups;
CREATE TRIGGER trg_groups_updated_at
  BEFORE UPDATE ON public.groups
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_expenses_updated_at ON public.expenses;
CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_settlements_updated_at ON public.settlements;
CREATE TRIGGER trg_settlements_updated_at
  BEFORE UPDATE ON public.settlements
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Auth -> profiles sync trigger (copies display fields only, never roles)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_raw_name text;
  v_safe_name text;
BEGIN
  v_raw_name := COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'مستخدم جديد'
  );
  v_safe_name := LEFT(v_raw_name, 80);
  IF char_length(v_safe_name) < 2 THEN
    v_safe_name := 'مستخدم ' || v_safe_name;
  END IF;

  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, v_safe_name)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. Invite code generator (pure pg_catalog using gen_random_uuid())
--    Alphabet excludes ambiguous characters: 0, O, 1, I
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.generate_invite_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_alphabet CONSTANT text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text := '';
  v_idx integer;
BEGIN
  v_bytes := pg_catalog.decode(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 'hex');
  FOR i IN 0..7 LOOP
    v_idx := (pg_catalog.get_byte(v_bytes, i) % 32) + 1;
    v_code := v_code || pg_catalog.substr(v_alphabet, v_idx, 1);
  END LOOP;
  RETURN v_code;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. RLS Helper Functions (placed in non-exposed `private` schema to avoid
--    recursive RLS policies and avoid exposing helpers as public API endpoints)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_group_member(p_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_members gm
    WHERE gm.group_id = p_group_id
      AND gm.user_id = (SELECT auth.uid())
      AND gm.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION private.is_group_admin(p_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_members gm
    WHERE gm.group_id = p_group_id
      AND gm.user_id = (SELECT auth.uid())
      AND gm.is_active = true
      AND gm.role IN ('owner', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION private.is_group_owner(p_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_members gm
    WHERE gm.group_id = p_group_id
      AND gm.user_id = (SELECT auth.uid())
      AND gm.is_active = true
      AND gm.role = 'owner'
  );
$$;

CREATE OR REPLACE FUNCTION private.shares_group_with(p_other_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_members me
    JOIN public.group_members other
      ON other.group_id = me.group_id
    WHERE me.user_id = (SELECT auth.uid())
      AND me.is_active = true
      AND other.user_id = p_other_user_id
  );
$$;

GRANT USAGE ON SCHEMA private TO authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM anon;
GRANT EXECUTE ON FUNCTION private.is_group_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_group_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_group_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.shares_group_with(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Expense Integrity Triggers
-- ----------------------------------------------------------------------------
-- 5a. Immutable fields + receipt_path namespace guard
CREATE OR REPLACE FUNCTION private.protect_expense_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.id <> OLD.id OR NEW.group_id <> OLD.group_id OR NEW.paid_by <> OLD.paid_by THEN
    RAISE EXCEPTION 'Cannot change immutable expense identity fields (id, group_id, paid_by).'
      USING ERRCODE = '22000';
  END IF;

  IF NEW.receipt_path IS NOT NULL
     AND NEW.receipt_path NOT LIKE (NEW.group_id::text || '/' || NEW.id::text || '/%') THEN
    RAISE EXCEPTION 'Invalid receipt_path prefix for this group and expense.'
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_expenses_protect_fields ON public.expenses;
CREATE TRIGGER trg_expenses_protect_fields
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION private.protect_expense_fields();

-- 5b. Deferred constraint trigger verifying SUM(share_amount) = expenses.amount
--     and COUNT(participants) >= 1 at transaction commit.
CREATE OR REPLACE FUNCTION private.verify_expense_split_sum()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_expense_id uuid;
  v_amount numeric(12, 2);
  v_deleted_at timestamptz;
  v_split_type text;
  v_sum numeric(12, 2);
  v_cnt integer;
  v_min numeric(12, 2);
  v_max numeric(12, 2);
BEGIN
  IF TG_TABLE_NAME = 'expenses' THEN
    v_expense_id := COALESCE(NEW.id, OLD.id);
  ELSE
    v_expense_id := COALESCE(NEW.expense_id, OLD.expense_id);
  END IF;

  SELECT e.amount, e.deleted_at, e.split_type
    INTO v_amount, v_deleted_at, v_split_type
  FROM public.expenses e
  WHERE e.id = v_expense_id;

  -- Deleted/cascaded expense needs no check.
  IF NOT FOUND OR v_deleted_at IS NOT NULL THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(SUM(ep.share_amount), 0), COUNT(*), MIN(ep.share_amount), MAX(ep.share_amount)
    INTO v_sum, v_cnt, v_min, v_max
  FROM public.expense_participants ep
  WHERE ep.expense_id = v_expense_id;

  IF v_cnt < 1 THEN
    RAISE EXCEPTION 'Expense % must have at least one participant.', v_expense_id
      USING ERRCODE = '23514';
  END IF;

  IF v_sum <> v_amount THEN
    RAISE EXCEPTION 'Participant shares sum (%) does not match expense amount (%) for expense %.',
      v_sum, v_amount, v_expense_id
      USING ERRCODE = '23514';
  END IF;

  IF v_split_type = 'equal' AND (v_max - v_min) > 0.01 THEN
    RAISE EXCEPTION 'Equal split shares must differ by at most 0.01 EGP (got min %, max %).',
      v_min, v_max
      USING ERRCODE = '23514';
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_verify_expense_sum_on_expenses ON public.expenses;
CREATE CONSTRAINT TRIGGER trg_verify_expense_sum_on_expenses
  AFTER INSERT OR UPDATE OF amount, split_type, deleted_at ON public.expenses
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION private.verify_expense_split_sum();

DROP TRIGGER IF EXISTS trg_verify_expense_sum_on_participants ON public.expense_participants;
CREATE CONSTRAINT TRIGGER trg_verify_expense_sum_on_participants
  AFTER INSERT OR UPDATE OR DELETE ON public.expense_participants
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION private.verify_expense_split_sum();

-- ----------------------------------------------------------------------------
-- 6. Settlement State-Machine Trigger (prevents tampering & self-confirmation)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.enforce_settlement_state_machine()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  -- Immutable payment facts
  IF NEW.id <> OLD.id
     OR NEW.group_id <> OLD.group_id
     OR NEW.from_user_id <> OLD.from_user_id
     OR NEW.to_user_id <> OLD.to_user_id
     OR NEW.amount <> OLD.amount
     OR NEW.payment_method <> OLD.payment_method
     OR NEW.payment_date <> OLD.payment_date
     OR NEW.note IS DISTINCT FROM OLD.note
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Settlement payment details are immutable once recorded.'
      USING ERRCODE = '22000';
  END IF;

  -- Terminal states cannot be modified again
  IF OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'Settlement is already finalized (%) and cannot be modified.', OLD.status
      USING ERRCODE = '22000';
  END IF;

  IF NEW.status = 'confirmed' THEN
    IF v_uid <> OLD.to_user_id THEN
      RAISE EXCEPTION 'Only the payment receiver can confirm this settlement.'
        USING ERRCODE = '42501';
    END IF;
    NEW.confirmed_at := now();
    NEW.confirmed_by := v_uid;
    NEW.rejection_reason := NULL;

  ELSIF NEW.status = 'rejected' THEN
    IF v_uid <> OLD.to_user_id THEN
      RAISE EXCEPTION 'Only the payment receiver can reject this settlement.'
        USING ERRCODE = '42501';
    END IF;
    NEW.confirmed_at := NULL;
    NEW.confirmed_by := NULL;

  ELSIF NEW.status = 'cancelled' THEN
    IF v_uid <> OLD.from_user_id THEN
      RAISE EXCEPTION 'Only the payment sender can cancel this settlement.'
        USING ERRCODE = '42501';
    END IF;
    NEW.confirmed_at := NULL;
    NEW.confirmed_by := NULL;
    NEW.rejection_reason := NULL;

  ELSE
    RAISE EXCEPTION 'Invalid settlement status transition from % to %.', OLD.status, NEW.status
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_settlements_state_machine ON public.settlements;
CREATE TRIGGER trg_settlements_state_machine
  BEFORE UPDATE ON public.settlements
  FOR EACH ROW EXECUTE FUNCTION private.enforce_settlement_state_machine();

-- ----------------------------------------------------------------------------
-- 7. Atomic Public RPC Functions
-- ----------------------------------------------------------------------------

-- 7a. Create group + owner membership atomically
CREATE OR REPLACE FUNCTION public.create_group(
  p_name text,
  p_description text DEFAULT NULL
)
RETURNS public.groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_code text;
  v_attempts integer := 0;
  v_group public.groups;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'Group name must be between 2 and 80 characters.' USING ERRCODE = '22023';
  END IF;

  LOOP
    v_attempts := v_attempts + 1;
    v_code := private.generate_invite_code();
    BEGIN
      INSERT INTO public.groups (name, description, currency, invite_code, created_by)
      VALUES (btrim(p_name), NULLIF(btrim(p_description), ''), 'EGP', v_code, v_uid)
      RETURNING * INTO v_group;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempts >= 10 THEN
        RAISE EXCEPTION 'Failed to generate a unique invite code. Please retry.';
      END IF;
    END;
  END LOOP;

  INSERT INTO public.group_members (group_id, user_id, role, is_active)
  VALUES (v_group.id, v_uid, 'owner', true);

  RETURN v_group;
END;
$$;

-- 7b. Join group by invite code (bypasses SELECT RLS safely after validating code)
CREATE OR REPLACE FUNCTION public.join_group_by_invite_code(p_code text)
RETURNS public.groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_norm text := upper(btrim(COALESCE(p_code, '')));
  v_group public.groups;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF v_norm !~ '^[A-HJ-NP-Z2-9]{8}$' THEN
    RAISE EXCEPTION 'رمز الدعوة غير صحيح.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_group
  FROM public.groups g
  WHERE g.invite_code = v_norm;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'لم يتم العثور على مجموعة بهذا الرمز.' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.group_members (group_id, user_id, role, is_active, left_at)
  VALUES (v_group.id, v_uid, 'member', true, NULL)
  ON CONFLICT (group_id, user_id) DO UPDATE
    SET is_active = true,
        left_at = NULL,
        joined_at = CASE WHEN public.group_members.is_active THEN public.group_members.joined_at ELSE now() END;

  RETURN v_group;
END;
$$;

-- 7c. Regenerate invite code (owner/admin only)
CREATE OR REPLACE FUNCTION public.regenerate_invite_code(p_group_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_code text;
  v_attempts integer := 0;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT private.is_group_admin(p_group_id) THEN
    RAISE EXCEPTION 'Only group owner or admin can regenerate the invite code.' USING ERRCODE = '42501';
  END IF;

  LOOP
    v_attempts := v_attempts + 1;
    v_code := private.generate_invite_code();
    BEGIN
      UPDATE public.groups
      SET invite_code = v_code
      WHERE id = p_group_id;
      RETURN v_code;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempts >= 10 THEN
        RAISE EXCEPTION 'Failed to generate a unique invite code.';
      END IF;
    END;
  END LOOP;
END;
$$;

-- 7d. Compute exact pairwise balances from current user's perspective
--     positive net_amount => other_user owes current_user
--     negative net_amount => current_user owes other_user
--     Payer's own share (ep.user_id = e.paid_by) is NEVER counted as a debt.
--     Only settlements with status = 'confirmed' reduce balances.
CREATE OR REPLACE FUNCTION public.get_group_balances(p_group_id uuid)
RETURNS TABLE (
  user_id uuid,
  other_user_id uuid,
  gross_other_owes_user numeric(12, 2),
  gross_user_owes_other numeric(12, 2),
  confirmed_other_paid_user numeric(12, 2),
  confirmed_user_paid_other numeric(12, 2),
  net_amount numeric(12, 2)
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT private.is_group_member(p_group_id) THEN
    RAISE EXCEPTION 'Access denied to this group.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH peers AS (
    SELECT gm.user_id AS peer_id
    FROM public.group_members gm
    WHERE gm.group_id = p_group_id
      AND gm.user_id <> v_uid
  ),
  expense_debts AS (
    SELECT
      CASE WHEN e.paid_by = v_uid THEN ep.user_id ELSE e.paid_by END AS peer_id,
      SUM(CASE WHEN e.paid_by = v_uid THEN ep.share_amount ELSE 0 END)::numeric(12, 2) AS other_owes_me,
      SUM(CASE WHEN ep.user_id = v_uid THEN ep.share_amount ELSE 0 END)::numeric(12, 2) AS i_owe_other
    FROM public.expenses e
    JOIN public.expense_participants ep
      ON ep.expense_id = e.id
     AND ep.group_id = e.group_id
    WHERE e.group_id = p_group_id
      AND e.deleted_at IS NULL
      AND ep.user_id <> e.paid_by
      AND (e.paid_by = v_uid OR ep.user_id = v_uid)
    GROUP BY 1
  ),
  confirmed_payments AS (
    SELECT
      CASE WHEN s.to_user_id = v_uid THEN s.from_user_id ELSE s.to_user_id END AS peer_id,
      SUM(CASE WHEN s.to_user_id = v_uid THEN s.amount ELSE 0 END)::numeric(12, 2) AS other_paid_me,
      SUM(CASE WHEN s.from_user_id = v_uid THEN s.amount ELSE 0 END)::numeric(12, 2) AS i_paid_other
    FROM public.settlements s
    WHERE s.group_id = p_group_id
      AND s.status = 'confirmed'
      AND (s.from_user_id = v_uid OR s.to_user_id = v_uid)
    GROUP BY 1
  )
  SELECT
    v_uid AS user_id,
    p.peer_id AS other_user_id,
    COALESCE(ed.other_owes_me, 0.00)::numeric(12, 2) AS gross_other_owes_user,
    COALESCE(ed.i_owe_other, 0.00)::numeric(12, 2) AS gross_user_owes_other,
    COALESCE(cp.other_paid_me, 0.00)::numeric(12, 2) AS confirmed_other_paid_user,
    COALESCE(cp.i_paid_other, 0.00)::numeric(12, 2) AS confirmed_user_paid_other,
    (
      (COALESCE(ed.other_owes_me, 0.00) - COALESCE(cp.other_paid_me, 0.00))
      - (COALESCE(ed.i_owe_other, 0.00) - COALESCE(cp.i_paid_other, 0.00))
    )::numeric(12, 2) AS net_amount
  FROM peers p
  LEFT JOIN expense_debts ed ON ed.peer_id = p.peer_id
  LEFT JOIN confirmed_payments cp ON cp.peer_id = p.peer_id
  ORDER BY ABS(
    (COALESCE(ed.other_owes_me, 0.00) - COALESCE(cp.other_paid_me, 0.00))
    - (COALESCE(ed.i_owe_other, 0.00) - COALESCE(cp.i_paid_other, 0.00))
  ) DESC;
END;
$$;

-- 7e. Create expense + participants atomically
--     p_participants format: [{"user_id": "<uuid>", "share_amount": 200.00}, ...]
CREATE OR REPLACE FUNCTION public.create_expense_with_participants(
  p_group_id uuid,
  p_title text,
  p_amount numeric(12, 2),
  p_category text,
  p_split_type text,
  p_expense_date date,
  p_participants jsonb,
  p_description text DEFAULT NULL,
  p_receipt_path text DEFAULT NULL,
  p_expense_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_expense_id uuid := COALESCE(p_expense_id, gen_random_uuid());
  v_item jsonb;
  v_participant_id uuid;
  v_share numeric(12, 2);
  v_total numeric(12, 2) := 0;
  v_cnt integer := 0;
  v_min numeric(12, 2);
  v_max numeric(12, 2);
BEGIN
  IF v_uid IS NULL OR NOT private.is_group_member(p_group_id) THEN
    RAISE EXCEPTION 'Access denied to this group.' USING ERRCODE = '42501';
  END IF;

  IF p_receipt_path IS NOT NULL
     AND p_receipt_path NOT LIKE (p_group_id::text || '/' || v_expense_id::text || '/%') THEN
    RAISE EXCEPTION 'Invalid receipt path.' USING ERRCODE = '22023';
  END IF;

  IF p_participants IS NULL OR jsonb_typeof(p_participants) <> 'array' OR jsonb_array_length(p_participants) < 1 THEN
    RAISE EXCEPTION 'At least one participant must be selected.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.expenses (
    id, group_id, paid_by, title, description, amount, category, split_type, expense_date, receipt_path
  ) VALUES (
    v_expense_id,
    p_group_id,
    v_uid,
    btrim(p_title),
    NULLIF(btrim(p_description), ''),
    p_amount,
    p_category,
    p_split_type,
    COALESCE(p_expense_date, CURRENT_DATE),
    p_receipt_path
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_participants) LOOP
    v_participant_id := (v_item ->> 'user_id')::uuid;
    v_share := (v_item ->> 'share_amount')::numeric(12, 2);

    IF v_share IS NULL OR v_share <= 0 THEN
      RAISE EXCEPTION 'Each participant share must be greater than zero.' USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = p_group_id
        AND gm.user_id = v_participant_id
        AND gm.is_active = true
    ) THEN
      RAISE EXCEPTION 'Participant % is not an active member of this group.', v_participant_id
        USING ERRCODE = '23503';
    END IF;

    INSERT INTO public.expense_participants (expense_id, group_id, user_id, share_amount)
    VALUES (v_expense_id, p_group_id, v_participant_id, v_share);

    v_total := v_total + v_share;
    v_cnt := v_cnt + 1;
    v_min := LEAST(COALESCE(v_min, v_share), v_share);
    v_max := GREATEST(COALESCE(v_max, v_share), v_share);
  END LOOP;

  IF v_total <> p_amount THEN
    RAISE EXCEPTION 'مجموع الأنصبة (%) لا يساوي إجمالي المصروف (%).', v_total, p_amount
      USING ERRCODE = '23514';
  END IF;

  IF p_split_type = 'equal' AND (v_max - v_min) > 0.01 THEN
    RAISE EXCEPTION 'التقسيم المتساوي لا يسمح بفرق أكبر من 0.01 ج.م بين الأعضاء.'
      USING ERRCODE = '23514';
  END IF;

  RETURN v_expense_id;
END;
$$;

-- 7f. Update expense + replace participants atomically (payer or owner/admin only)
CREATE OR REPLACE FUNCTION public.update_expense_with_participants(
  p_expense_id uuid,
  p_title text,
  p_amount numeric(12, 2),
  p_category text,
  p_split_type text,
  p_expense_date date,
  p_participants jsonb,
  p_description text DEFAULT NULL,
  p_receipt_path text DEFAULT NULL,
  p_clear_receipt boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_exp public.expenses;
  v_item jsonb;
  v_participant_id uuid;
  v_share numeric(12, 2);
  v_total numeric(12, 2) := 0;
  v_min numeric(12, 2);
  v_max numeric(12, 2);
  v_next_receipt text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_exp
  FROM public.expenses e
  WHERE e.id = p_expense_id
    AND e.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_exp.paid_by <> v_uid AND NOT private.is_group_admin(v_exp.group_id) THEN
    RAISE EXCEPTION 'فقط دافع المصروف أو مدير المجموعة يمكنه تعديل هذا المصروف.'
      USING ERRCODE = '42501';
  END IF;

  IF p_participants IS NULL OR jsonb_typeof(p_participants) <> 'array' OR jsonb_array_length(p_participants) < 1 THEN
    RAISE EXCEPTION 'At least one participant must be selected.' USING ERRCODE = '22023';
  END IF;

  v_next_receipt := CASE
    WHEN p_clear_receipt THEN NULL
    WHEN p_receipt_path IS NOT NULL THEN p_receipt_path
    ELSE v_exp.receipt_path
  END;

  UPDATE public.expenses
  SET title = btrim(p_title),
      description = NULLIF(btrim(p_description), ''),
      amount = p_amount,
      category = p_category,
      split_type = p_split_type,
      expense_date = COALESCE(p_expense_date, expense_date),
      receipt_path = v_next_receipt
  WHERE id = p_expense_id;

  DELETE FROM public.expense_participants
  WHERE expense_id = p_expense_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_participants) LOOP
    v_participant_id := (v_item ->> 'user_id')::uuid;
    v_share := (v_item ->> 'share_amount')::numeric(12, 2);

    IF v_share IS NULL OR v_share <= 0 THEN
      RAISE EXCEPTION 'Each participant share must be greater than zero.' USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = v_exp.group_id
        AND gm.user_id = v_participant_id
        AND gm.is_active = true
    ) THEN
      RAISE EXCEPTION 'Participant % does not belong to this group.', v_participant_id
        USING ERRCODE = '23503';
    END IF;

    INSERT INTO public.expense_participants (expense_id, group_id, user_id, share_amount)
    VALUES (p_expense_id, v_exp.group_id, v_participant_id, v_share);

    v_total := v_total + v_share;
    v_min := LEAST(COALESCE(v_min, v_share), v_share);
    v_max := GREATEST(COALESCE(v_max, v_share), v_share);
  END LOOP;

  IF v_total <> p_amount THEN
    RAISE EXCEPTION 'مجموع الأنصبة (%) لا يساوي إجمالي المصروف (%).', v_total, p_amount
      USING ERRCODE = '23514';
  END IF;

  IF p_split_type = 'equal' AND (v_max - v_min) > 0.01 THEN
    RAISE EXCEPTION 'التقسيم المتساوي لا يسمح بفرق أكبر من 0.01 ج.م بين الأعضاء.'
      USING ERRCODE = '23514';
  END IF;

  RETURN p_expense_id;
END;
$$;

-- 7g. Soft delete expense (payer or owner/admin only)
CREATE OR REPLACE FUNCTION public.soft_delete_expense(p_expense_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_exp public.expenses;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_exp
  FROM public.expenses e
  WHERE e.id = p_expense_id
    AND e.deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_exp.paid_by <> v_uid AND NOT private.is_group_admin(v_exp.group_id) THEN
    RAISE EXCEPTION 'فقط دافع المصروف أو مدير المجموعة يمكنه حذف هذا المصروف.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.expenses
  SET deleted_at = now(),
      deleted_by = v_uid
  WHERE id = p_expense_id;
END;
$$;

-- 7h. Settlement action RPCs (state-machine trigger also enforces every rule)
CREATE OR REPLACE FUNCTION public.confirm_settlement(p_settlement_id uuid)
RETURNS public.settlements
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_row public.settlements;
BEGIN
  UPDATE public.settlements
  SET status = 'confirmed'
  WHERE id = p_settlement_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'لم يتم العثور على الدفعة أو لا تملك صلاحية تأكيدها.' USING ERRCODE = '42501';
  END IF;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_settlement(
  p_settlement_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS public.settlements
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_row public.settlements;
BEGIN
  UPDATE public.settlements
  SET status = 'rejected',
      rejection_reason = NULLIF(btrim(p_reason), '')
  WHERE id = p_settlement_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'لم يتم العثور على الدفعة أو لا تملك صلاحية رفضها.' USING ERRCODE = '42501';
  END IF;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_settlement(p_settlement_id uuid)
RETURNS public.settlements
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_row public.settlements;
BEGIN
  UPDATE public.settlements
  SET status = 'cancelled'
  WHERE id = p_settlement_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'لم يتم العثور على الدفعة أو لا تملك صلاحية إلغائها.' USING ERRCODE = '42501';
  END IF;

  RETURN v_row;
END;
$$;

-- 7i. Leave group safely (requires 0 unsettled net balances with all members)
CREATE OR REPLACE FUNCTION public.leave_group(p_group_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_has_unsettled boolean;
  v_owner_count integer;
  v_is_owner boolean;
BEGIN
  IF v_uid IS NULL OR NOT private.is_group_member(p_group_id) THEN
    RAISE EXCEPTION 'Access denied.' USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.get_group_balances(p_group_id) b
    WHERE b.net_amount <> 0
  ) INTO v_has_unsettled;

  IF v_has_unsettled THEN
    RAISE EXCEPTION 'لا يمكنك مغادرة المجموعة قبل تسوية جميع الأرصدة المستحقة.'
      USING ERRCODE = '22000';
  END IF;

  v_is_owner := private.is_group_owner(p_group_id);
  IF v_is_owner THEN
    SELECT COUNT(*) INTO v_owner_count
    FROM public.group_members gm
    WHERE gm.group_id = p_group_id AND gm.is_active = true AND gm.role = 'owner';

    IF v_owner_count <= 1 THEN
      RAISE EXCEPTION 'لا يمكن للمؤسس الوحيد مغادرة المجموعة قبل نقل الملكية لعضو آخر.'
        USING ERRCODE = '22000';
    END IF;
  END IF;

  UPDATE public.group_members
  SET is_active = false,
      left_at = now()
  WHERE group_id = p_group_id
    AND user_id = v_uid;
END;
$$;

-- Revoke PUBLIC/anon access from all public RPCs, grant to authenticated only
REVOKE ALL ON FUNCTION public.create_group(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_group_by_invite_code(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.regenerate_invite_code(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_group_balances(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_expense_with_participants(uuid, text, numeric, text, text, date, jsonb, text, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_expense_with_participants(uuid, text, numeric, text, text, date, jsonb, text, text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.soft_delete_expense(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.confirm_settlement(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reject_settlement(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_settlement(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.leave_group(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_group(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_group_by_invite_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.regenerate_invite_code(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_group_balances(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_expense_with_participants(uuid, text, numeric, text, text, date, jsonb, text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_expense_with_participants(uuid, text, numeric, text, text, date, jsonb, text, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.soft_delete_expense(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_settlement(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_settlement(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_settlement(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_group(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 8. Convenience View (strictly security_invoker = true so RLS is enforced)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.active_expenses
WITH (security_invoker = true) AS
SELECT *
FROM public.expenses
WHERE deleted_at IS NULL;

REVOKE ALL ON public.active_expenses FROM PUBLIC, anon;
GRANT SELECT ON public.active_expenses TO authenticated;
