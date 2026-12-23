-- ============================================================================
-- Migration 0005: Private Storage Buckets & Strict Path-Based RLS Policies
-- ============================================================================

-- 1. Create / update 5 private buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'study-materials',
    'study-materials',
    false,
    26214400,
    ARRAY[
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'text/markdown',
      'image/png',
      'image/jpeg'
    ]
  ),
  (
    'music',
    'music',
    false,
    52428800,
    ARRAY[
      'audio/*',
      'video/mp4',
      'video/quicktime',
      'video/webm'
    ]
  ),
  (
    'ambient-sounds',
    'ambient-sounds',
    false,
    26214400,
    ARRAY['audio/*']
  ),
  (
    'music-covers',
    'music-covers',
    false,
    5242880,
    ARRAY['image/png', 'image/jpeg', 'image/webp']
  ),
  (
    'avatars',
    'avatars',
    false,
    5242880,
    ARRAY['image/png', 'image/jpeg', 'image/webp']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Storage Object Policies (SELECT, INSERT, UPDATE, DELETE)

-- ---- Bucket: study-materials (documents/<uid>/..., notes/<uid>/..., questions/...) ----

DROP POLICY IF EXISTS "study_materials_documents_select" ON storage.objects;
CREATE POLICY "study_materials_documents_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'documents'
    AND (
      (storage.foldername(name))[2] = (SELECT auth.uid())::text
      OR EXISTS (
        SELECT 1
        FROM public.study_documents sd
        WHERE sd.storage_path = name
          AND (
            sd.is_public = true
            OR sd.uploaded_by = (SELECT auth.uid())
            OR public.is_teacher_or_admin()
          )
      )
    )
  );

DROP POLICY IF EXISTS "study_materials_documents_insert" ON storage.objects;
CREATE POLICY "study_materials_documents_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'documents'
    AND (
      (storage.foldername(name))[2] = (SELECT auth.uid())::text
      OR public.is_admin_mfa()
    )
  );

DROP POLICY IF EXISTS "study_materials_documents_update" ON storage.objects;
CREATE POLICY "study_materials_documents_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'documents'
    AND (
      (storage.foldername(name))[2] = (SELECT auth.uid())::text
      OR public.is_admin_mfa()
    )
  )
  WITH CHECK (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'documents'
    AND (
      (storage.foldername(name))[2] = (SELECT auth.uid())::text
      OR public.is_admin_mfa()
    )
  );

DROP POLICY IF EXISTS "study_materials_documents_delete" ON storage.objects;
CREATE POLICY "study_materials_documents_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'documents'
    AND (
      (storage.foldername(name))[2] = (SELECT auth.uid())::text
      OR public.is_admin_mfa()
    )
  );

-- notes/<uid>/...
DROP POLICY IF EXISTS "study_materials_notes_select" ON storage.objects;
CREATE POLICY "study_materials_notes_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'notes'
    AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "study_materials_notes_insert" ON storage.objects;
CREATE POLICY "study_materials_notes_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'notes'
    AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "study_materials_notes_update" ON storage.objects;
CREATE POLICY "study_materials_notes_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'notes'
    AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'notes'
    AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "study_materials_notes_delete" ON storage.objects;
CREATE POLICY "study_materials_notes_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'notes'
    AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
  );

-- questions/...
DROP POLICY IF EXISTS "study_materials_questions_select" ON storage.objects;
CREATE POLICY "study_materials_questions_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'questions'
    AND (SELECT auth.uid()) IS NOT NULL
  );

DROP POLICY IF EXISTS "study_materials_questions_insert" ON storage.objects;
CREATE POLICY "study_materials_questions_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'questions'
    AND public.is_teacher_or_admin()
  );

DROP POLICY IF EXISTS "study_materials_questions_update" ON storage.objects;
CREATE POLICY "study_materials_questions_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'questions'
    AND public.is_teacher_or_admin()
  )
  WITH CHECK (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'questions'
    AND public.is_teacher_or_admin()
  );

DROP POLICY IF EXISTS "study_materials_questions_delete" ON storage.objects;
CREATE POLICY "study_materials_questions_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = 'questions'
    AND public.is_teacher_or_admin()
  );

-- ---- Bucket: music ----
DROP POLICY IF EXISTS "music_select_authenticated" ON storage.objects;
CREATE POLICY "music_select_authenticated"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'music' AND (SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "music_insert_admin" ON storage.objects;
CREATE POLICY "music_insert_admin"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'music' AND public.is_admin_mfa());

DROP POLICY IF EXISTS "music_update_admin" ON storage.objects;
CREATE POLICY "music_update_admin"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'music' AND public.is_admin_mfa())
  WITH CHECK (bucket_id = 'music' AND public.is_admin_mfa());

DROP POLICY IF EXISTS "music_delete_admin" ON storage.objects;
CREATE POLICY "music_delete_admin"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'music' AND public.is_admin_mfa());

-- ---- Bucket: ambient-sounds ----
DROP POLICY IF EXISTS "ambient_sounds_select_authenticated" ON storage.objects;
CREATE POLICY "ambient_sounds_select_authenticated"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'ambient-sounds' AND (SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "ambient_sounds_insert_admin" ON storage.objects;
CREATE POLICY "ambient_sounds_insert_admin"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'ambient-sounds' AND public.is_admin_mfa());

DROP POLICY IF EXISTS "ambient_sounds_update_admin" ON storage.objects;
CREATE POLICY "ambient_sounds_update_admin"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'ambient-sounds' AND public.is_admin_mfa())
  WITH CHECK (bucket_id = 'ambient-sounds' AND public.is_admin_mfa());

DROP POLICY IF EXISTS "ambient_sounds_delete_admin" ON storage.objects;
CREATE POLICY "ambient_sounds_delete_admin"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'ambient-sounds' AND public.is_admin_mfa());

-- ---- Bucket: music-covers ----
DROP POLICY IF EXISTS "music_covers_select_authenticated" ON storage.objects;
CREATE POLICY "music_covers_select_authenticated"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'music-covers' AND (SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "music_covers_insert_admin" ON storage.objects;
CREATE POLICY "music_covers_insert_admin"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'music-covers' AND public.is_admin_mfa());

DROP POLICY IF EXISTS "music_covers_update_admin" ON storage.objects;
CREATE POLICY "music_covers_update_admin"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'music-covers' AND public.is_admin_mfa())
  WITH CHECK (bucket_id = 'music-covers' AND public.is_admin_mfa());

DROP POLICY IF EXISTS "music_covers_delete_admin" ON storage.objects;
CREATE POLICY "music_covers_delete_admin"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'music-covers' AND public.is_admin_mfa());

-- ---- Bucket: avatars (<uid>/...) ----
DROP POLICY IF EXISTS "avatars_select_authenticated" ON storage.objects;
CREATE POLICY "avatars_select_authenticated"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'avatars' AND (SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "avatars_insert_own" ON storage.objects;
CREATE POLICY "avatars_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "avatars_update_own" ON storage.objects;
CREATE POLICY "avatars_update_own"
  ON storage.objects FOR UPDATE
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
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
