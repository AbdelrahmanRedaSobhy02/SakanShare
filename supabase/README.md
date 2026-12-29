# SakanShare — Supabase Database Setup

Run the migrations in `supabase/migrations/` **in exact order** inside your Supabase project's **SQL Editor** (or via `supabase db push`):

1. `0001_init_schema.sql` — Creates the non-exposed `private` schema, 6 normalized tables (`profiles`, `groups`, `group_members`, `expenses`, `expense_participants`, `settlements`), composite foreign keys, check constraints, and indexes.
2. `0002_functions_triggers.sql` — Creates `updated_at` triggers, `auth.users` → `profiles` sync trigger, RLS helper functions in `private`, deferred split-sum verification trigger, settlement state-machine trigger, atomic RPC functions, and the `security_invoker` `active_expenses` view.
3. `0003_rls_policies.sql` — Enables RLS on all tables, configures explicit least-privilege grants, and adds policies using `TO authenticated` + `(SELECT auth.uid())`.
4. `0004_storage_policies.sql` — Creates the **private** `receipts` bucket (5 MB, JPEG/PNG/WebP) and `avatars` bucket (2 MB, JPEG/PNG/WebP) with strict Storage RLS policies.

## Environment Variables

Copy `.env.example` to `.env.local` in the project root:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

> **Security:** Never place a `service_role` or `sb_secret_` key in frontend code or `.env.local`.

## Post-Migration Security Smoke Tests

You can verify these behaviors once your Supabase project is running (see `supabase/verify_rls.sql` for a quick checklist):

1. User B (not in Group 1) gets `0` rows querying `groups`, `expenses`, `expense_participants`, `settlements` for Group 1.
2. Calling `create_expense_with_participants` where `SUM(share_amount) <> amount` raises an error and inserts nothing.
3. Calling `update_expense_with_participants` or `soft_delete_expense` as a regular member who is not the payer raises `42501`.
4. Recording a settlement with `status = 'confirmed'` directly fails RLS.
5. Calling `confirm_settlement` as the **sender** (`from_user_id`) fails; calling it as the **receiver** (`to_user_id`) succeeds and updates `get_group_balances`.
6. Downloading a receipt URL directly without a signed URL fails because `receipts` is private (`public = false`).
