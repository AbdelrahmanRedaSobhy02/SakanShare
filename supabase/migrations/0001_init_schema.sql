
-- ============================================================================
-- SakanShare Migration 0004: Private Receipt Storage & Avatar Storage Policies
-- ============================================================================

-- 1. Create buckets

INSERT INTO storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
VALUES (
  'receipts',
  'receipts',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
VALUES (
  'avatars',
  'avatars',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;


-- 2. Safe UUID parser

CREATE OR REPLACE FUNCTION private.try_parse_uuid(p_text text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN p_text::uuid;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.try_parse_uuid(text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.try_parse_uuid(text)
TO authenticated;


-- 3. Verify receipt belongs to the specified group and expense

CREATE OR REPLACE FUNCTION private.receipt_matches_expense(
  p_group_id uuid,
  p_expense_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.expenses e
    WHERE e.id = p_expense_id
      AND e.group_id = p_group_id
  );
$$;

REVOKE ALL ON FUNCTION private.receipt_matches_expense(uuid, uuid)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.receipt_matches_expense(uuid, uuid)
TO authenticated;


-- 4. Private receipts policies

DROP POLICY IF EXISTS "receipts_select_group_member" ON storage.objects;

CREATE POLICY "receipts_select_group_member"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'receipts'
  AND private.try_parse_uuid((storage.foldername(name))[1]) IS NOT NULL
  AND private.try_parse_uuid((storage.foldername(name))[2]) IS NOT NULL
  AND private.is_group_member(
    private.try_parse_uuid((storage.foldername(name))[1])
  )
  AND private.receipt_matches_expense(
    private.try_parse_uuid((storage.foldername(name))[1]),
    private.try_parse_uuid((storage.foldername(name))[2])
  )
);


DROP POLICY IF EXISTS "receipts_insert_group_member" ON storage.objects;

CREATE POLICY "receipts_insert_group_member"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'receipts'
  AND private.try_parse_uuid((storage.foldername(name))[1]) IS NOT NULL
  AND private.try_parse_uuid((storage.foldername(name))[2]) IS NOT NULL
  AND private.is_group_member(
    private.try_parse_uuid((storage.foldername(name))[1])
  )
  AND private.receipt_matches_expense(
    private.try_parse_uuid((storage.foldername(name))[1]),
    private.try_parse_uuid((storage.foldername(name))[2])
  )
);


DROP POLICY IF EXISTS "receipts_update_owner_or_admin" ON storage.objects;

CREATE POLICY "receipts_update_owner_or_admin"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'receipts'
  AND private.try_parse_uuid((storage.foldername(name))[1]) IS NOT NULL
  AND private.try_parse_uuid((storage.foldername(name))[2]) IS NOT NULL
  AND private.receipt_matches_expense(
    private.try_parse_uuid((storage.foldername(name))[1]),
    private.try_parse_uuid((storage.foldername(name))[2])
  )
  AND (
    owner_id = (SELECT auth.uid())::text
    OR private.is_group_admin(
      private.try_parse_uuid((storage.foldername(name))[1])
    )
  )
)
WITH CHECK (
  bucket_id = 'receipts'
  AND private.try_parse_uuid((storage.foldername(name))[1]) IS NOT NULL
  AND private.try_parse_uuid((storage.foldername(name))[2]) IS NOT NULL
  AND private.is_group_member(
    private.try_parse_uuid((storage.foldername(name))[1])
  )
  AND private.receipt_matches_expense(
    private.try_parse_uuid((storage.foldername(name))[1]),
    private.try_parse_uuid((storage.foldername(name))[2])
  )
);


DROP POLICY IF EXISTS "receipts_delete_owner_or_admin" ON storage.objects;

CREATE POLICY "receipts_delete_owner_or_admin"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'receipts'
  AND private.try_parse_uuid((storage.foldername(name))[1]) IS NOT NULL
  AND private.try_parse_uuid((storage.foldername(name))[2]) IS NOT NULL
  AND private.receipt_matches_expense(
    private.try_parse_uuid((storage.foldername(name))[1]),
    private.try_parse_uuid((storage.foldername(name))[2])
  )
  AND (
    owner_id = (SELECT auth.uid())::text
    OR private.is_group_admin(
      private.try_parse_uuid((storage.foldername(name))[1])
    )
  )
);


-- 5. Avatars policies

DROP POLICY IF EXISTS "avatars_select_public" ON storage.objects;

CREATE POLICY "avatars_select_public"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (
  bucket_id = 'avatars'
);


DROP POLICY IF EXISTS "avatars_insert_own" ON storage.objects;

CREATE POLICY "avatars_insert_own"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);


DROP POLICY IF EXISTS "avatars_update_own" ON storage.objects;

CREATE POLICY "avatars_update_own"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
)
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);


DROP POLICY IF EXISTS "avatars_delete_own" ON storage.objects;

CREATE POLICY "avatars_delete_own"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);
