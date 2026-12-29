-- ============================================================================
-- SakanShare Migration Verification Script (Dry-Run — Rolls Back Changes)
-- ============================================================================
-- Run this in Supabase SQL Editor after executing migrations 0001..0004.
-- It verifies table existence, RLS enablement, constraints, and key RPCs.

-- 1. Check all 6 tables exist and have RLS enabled
SELECT
  schemaname,
  tablename,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles',
    'groups',
    'group_members',
    'expenses',
    'expense_participants',
    'settlements'
  )
ORDER BY tablename;

-- 2. Confirm active_expenses view uses security_invoker = true
SELECT
  c.relname AS view_name,
  c.reloptions
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'active_expenses';

-- 3. Confirm receipts bucket is private (public = false)
SELECT id, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id IN ('receipts', 'avatars')
ORDER BY id;

-- 4. Confirm no public RPCs are executable by `anon`
SELECT
  p.proname AS function_name,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'create_group',
    'join_group_by_invite_code',
    'regenerate_invite_code',
    'get_group_balances',
    'create_expense_with_participants',
    'update_expense_with_participants',
    'soft_delete_expense',
    'confirm_settlement',
    'reject_settlement',
    'cancel_settlement',
    'leave_group'
  )
ORDER BY p.proname;
