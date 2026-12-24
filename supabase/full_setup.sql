-- ============================================================================
-- ECON STUDY - FULL DATABASE SETUP (Migrations 0001..0007 + Seed Data)
-- Run this entire script once in Supabase SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SOURCE: supabase\migrations\0001_core_users_security.sql
-- ----------------------------------------------------------------------------
-- ============================================================================
-- Migration 0001: Core Users, Settings, Notifications, Audit & Security
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  avatar_path TEXT,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'teacher', 'admin')),
  university TEXT,
  major TEXT,
  student_code TEXT,
  is_suspended BOOLEAN NOT NULL DEFAULT false,
  mfa_enforced BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark', 'system')),
  daily_study_target_minutes INT NOT NULL DEFAULT 60 CHECK (daily_study_target_minutes BETWEEN 5 AND 720),
  weekly_study_target_minutes INT NOT NULL DEFAULT 420 CHECK (weekly_study_target_minutes BETWEEN 30 AND 5040),
  pomodoro_focus_min INT NOT NULL DEFAULT 25 CHECK (pomodoro_focus_min BETWEEN 5 AND 180),
  pomodoro_break_min INT NOT NULL DEFAULT 5 CHECK (pomodoro_break_min BETWEEN 1 AND 60),
  notifications_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('exam', 'goal', 'system', 'ai', 'admin')),
  link_path TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_table TEXT,
  target_id TEXT,
  before_state JSONB,
  after_state JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.edge_rate_limits (
  rate_key TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  request_count INT NOT NULL DEFAULT 1
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_profiles_role_suspended ON public.profiles(role, is_suspended);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_severity ON public.security_events(severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_created ON public.admin_activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_edge_rate_limits_window ON public.edge_rate_limits(window_start);

-- ----------------------------------------------------------------------------
-- 2. Helper & Security Functions
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = (SELECT auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.has_aal2_mfa()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT coalesce((auth.jwt() ->> 'aal') = 'aal2', false);
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.role = 'admin'
      AND p.is_suspended = false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_mfa()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin() AND public.has_aal2_mfa();
$$;

CREATE OR REPLACE FUNCTION public.is_teacher_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role = 'teacher'
        AND p.is_suspended = false
    )
    OR public.is_admin_mfa()
  );
$$;

-- Signup trigger: always forces role = 'student'
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
BEGIN
  v_full_name := coalesce(
    nullif(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(NEW.email, ''), '@', 1), ''),
    'Sinh viên'
  );

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (NEW.id, coalesce(NEW.email, NEW.id::text || '@econ-study.local'), v_full_name, 'student')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Privilege column escalation guard on profiles
CREATE OR REPLACE FUNCTION public.guard_profile_privilege_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (
    NEW.role IS DISTINCT FROM OLD.role
    OR NEW.is_suspended IS DISTINCT FROM OLD.is_suspended
    OR NEW.mfa_enforced IS DISTINCT FROM OLD.mfa_enforced
  ) THEN
    IF NOT (
      current_user IN ('postgres', 'supabase_admin')
      OR auth.uid() IS NULL
      OR current_setting('role', true) = 'service_role'
      OR public.is_admin_mfa()
    ) THEN
      RAISE EXCEPTION 'Không có quyền thay đổi vai trò hoặc trạng thái bảo mật tài khoản.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Generic audit row trigger function (attached in 0006 to critical tables)
CREATE OR REPLACE FUNCTION public.audit_row_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID;
  v_actor_role TEXT;
  v_target_id TEXT;
  v_before JSONB;
  v_after JSONB;
  v_action TEXT;
BEGIN
  SELECT p.id, p.role
  INTO v_actor_id, v_actor_role
  FROM public.profiles p
  WHERE p.id = (SELECT auth.uid());

  v_action := lower(TG_OP) || '_' || TG_TABLE_NAME;

  IF TG_OP = 'INSERT' THEN
    v_before := NULL;
    v_after := to_jsonb(NEW);
    v_target_id := coalesce(v_after ->> 'id', '');
  ELSIF TG_OP = 'UPDATE' THEN
    v_before := to_jsonb(OLD);
    v_after := to_jsonb(NEW);
    v_target_id := coalesce(v_after ->> 'id', v_before ->> 'id', '');
  ELSE
    v_before := to_jsonb(OLD);
    v_after := NULL;
    v_target_id := coalesce(v_before ->> 'id', '');
  END IF;

  INSERT INTO public.admin_activity_logs (admin_id, action, target_table, target_id, before_state, after_state)
  VALUES (v_actor_id, v_action, TG_TABLE_NAME, v_target_id, v_before, v_after);

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    v_actor_id,
    coalesce(v_actor_role, current_setting('role', true)),
    v_action,
    TG_TABLE_NAME,
    v_target_id,
    jsonb_build_object('op', TG_OP, 'table', TG_TABLE_NAME)
  );

  RETURN NULL;
END;
$$;

-- Triggers for 0001
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_privilege_guard ON public.profiles;
CREATE TRIGGER trg_profiles_privilege_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privilege_columns();

DROP TRIGGER IF EXISTS trg_user_settings_updated_at ON public.user_settings;
CREATE TRIGGER trg_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edge_rate_limits ENABLE ROW LEVEL SECURITY;

-- profiles
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id OR public.is_admin_mfa());

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id OR public.is_admin_mfa())
  WITH CHECK ((SELECT auth.uid()) = id OR public.is_admin_mfa());

-- user_settings
DROP POLICY IF EXISTS "user_settings_all_own" ON public.user_settings;
CREATE POLICY "user_settings_all_own"
  ON public.user_settings FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- notifications
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "notifications_insert_own_or_admin" ON public.notifications;
CREATE POLICY "notifications_insert_own_or_admin"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id OR public.is_admin_mfa());

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "notifications_delete_own" ON public.notifications;
CREATE POLICY "notifications_delete_own"
  ON public.notifications FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- audit_logs, security_events, admin_activity_logs: Admin (AAL2) read-only
DROP POLICY IF EXISTS "audit_logs_admin_select" ON public.audit_logs;
CREATE POLICY "audit_logs_admin_select"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.is_admin_mfa());

DROP POLICY IF EXISTS "security_events_admin_select" ON public.security_events;
CREATE POLICY "security_events_admin_select"
  ON public.security_events FOR SELECT
  TO authenticated
  USING (public.is_admin_mfa());

DROP POLICY IF EXISTS "admin_activity_logs_admin_select" ON public.admin_activity_logs;
CREATE POLICY "admin_activity_logs_admin_select"
  ON public.admin_activity_logs FOR SELECT
  TO authenticated
  USING (public.is_admin_mfa());


-- ----------------------------------------------------------------------------
-- SOURCE: supabase\migrations\0002_academics_documents.sql
-- ----------------------------------------------------------------------------
-- ============================================================================
-- Migration 0002: Academics, Documents, Flashcards, Glossary & Personal Notes
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL,
  credits INT NOT NULL DEFAULT 3 CHECK (credits BETWEEN 1 AND 15),
  description TEXT,
  icon TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.chapters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  chapter_number INT NOT NULL CHECK (chapter_number >= 1),
  title TEXT NOT NULL,
  summary TEXT,
  theory_markdown TEXT,
  key_points JSONB NOT NULL DEFAULT '[]'::jsonb,
  concepts JSONB NOT NULL DEFAULT '[]'::jsonb,
  formulas JSONB NOT NULL DEFAULT '[]'::jsonb,
  examples JSONB NOT NULL DEFAULT '[]'::jsonb,
  review_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  exercises JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (subject_id, chapter_number)
);

CREATE TABLE IF NOT EXISTS public.glossary_terms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL,
  term TEXT NOT NULL,
  english_term TEXT,
  definition TEXT NOT NULL,
  formula_latex TEXT,
  example TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.flashcards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  front_text TEXT NOT NULL,
  back_text TEXT NOT NULL,
  hint TEXT,
  formula_latex TEXT,
  is_public BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.flashcard_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  flashcard_id UUID NOT NULL REFERENCES public.flashcards(id) ON DELETE CASCADE,
  ease_factor NUMERIC(4, 2) NOT NULL DEFAULT 2.50 CHECK (ease_factor >= 1.30),
  interval_days INT NOT NULL DEFAULT 0 CHECK (interval_days >= 0),
  repetitions INT NOT NULL DEFAULT 0 CHECK (repetitions >= 0),
  last_rating INT CHECK (last_rating BETWEEN 0 AND 5),
  was_wrong_last BOOLEAN NOT NULL DEFAULT false,
  next_review_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, flashcard_id)
);

CREATE TABLE IF NOT EXISTS public.study_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  file_name TEXT NOT NULL,
  file_ext TEXT NOT NULL CHECK (file_ext IN ('pdf', 'docx', 'pptx', 'xlsx', 'txt', 'md', 'png', 'jpg', 'jpeg')),
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 26214400),
  storage_path TEXT UNIQUE NOT NULL,
  extracted_text TEXT,
  extracted_chunks JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_public BOOLEAN NOT NULL DEFAULT true,
  download_count INT NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.document_bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.study_documents(id) ON DELETE CASCADE,
  page_number INT NOT NULL DEFAULT 1 CHECK (page_number >= 1),
  label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, document_id, page_number)
);

CREATE TABLE IF NOT EXISTS public.document_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.study_documents(id) ON DELETE CASCADE,
  page_number INT,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.personal_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL,
  linked_question_id UUID,
  title TEXT NOT NULL,
  content_markdown TEXT NOT NULL DEFAULT '',
  formulas JSONB NOT NULL DEFAULT '[]'::jsonb,
  attachment_paths TEXT[] NOT NULL DEFAULT '{}'::text[],
  is_important BOOLEAN NOT NULL DEFAULT false,
  is_wrong_question_note BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_subjects_sort_active ON public.subjects(sort_order, is_active);
CREATE INDEX IF NOT EXISTS idx_chapters_subject_sort ON public.chapters(subject_id, sort_order, chapter_number);
CREATE INDEX IF NOT EXISTS idx_glossary_subject_term ON public.glossary_terms(subject_id, term);
CREATE INDEX IF NOT EXISTS idx_flashcards_subject_chapter ON public.flashcards(subject_id, chapter_id, is_public);
CREATE INDEX IF NOT EXISTS idx_flashcards_user ON public.flashcards(user_id);
CREATE INDEX IF NOT EXISTS idx_flashcard_reviews_due ON public.flashcard_reviews(user_id, next_review_at);
CREATE INDEX IF NOT EXISTS idx_study_documents_subject ON public.study_documents(subject_id, chapter_id, is_public);
CREATE INDEX IF NOT EXISTS idx_study_documents_uploader ON public.study_documents(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_document_bookmarks_user_doc ON public.document_bookmarks(user_id, document_id);
CREATE INDEX IF NOT EXISTS idx_document_notes_user_doc ON public.document_notes(user_id, document_id);
CREATE INDEX IF NOT EXISTS idx_personal_notes_user_updated ON public.personal_notes(user_id, updated_at DESC);

-- Triggers for updated_at
DROP TRIGGER IF EXISTS trg_subjects_updated_at ON public.subjects;
CREATE TRIGGER trg_subjects_updated_at
  BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_chapters_updated_at ON public.chapters;
CREATE TRIGGER trg_chapters_updated_at
  BEFORE UPDATE ON public.chapters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_glossary_terms_updated_at ON public.glossary_terms;
CREATE TRIGGER trg_glossary_terms_updated_at
  BEFORE UPDATE ON public.glossary_terms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_flashcards_updated_at ON public.flashcards;
CREATE TRIGGER trg_flashcards_updated_at
  BEFORE UPDATE ON public.flashcards
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_study_documents_updated_at ON public.study_documents;
CREATE TRIGGER trg_study_documents_updated_at
  BEFORE UPDATE ON public.study_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_document_notes_updated_at ON public.document_notes;
CREATE TRIGGER trg_document_notes_updated_at
  BEFORE UPDATE ON public.document_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_personal_notes_updated_at ON public.personal_notes;
CREATE TRIGGER trg_personal_notes_updated_at
  BEFORE UPDATE ON public.personal_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.glossary_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flashcards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flashcard_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_notes ENABLE ROW LEVEL SECURITY;

-- subjects: Authenticated read; Admin(MFA) write
DROP POLICY IF EXISTS "subjects_select_authenticated" ON public.subjects;
CREATE POLICY "subjects_select_authenticated"
  ON public.subjects FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "subjects_insert_admin" ON public.subjects;
CREATE POLICY "subjects_insert_admin"
  ON public.subjects FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_mfa());

DROP POLICY IF EXISTS "subjects_update_admin" ON public.subjects;
CREATE POLICY "subjects_update_admin"
  ON public.subjects FOR UPDATE
  TO authenticated
  USING (public.is_admin_mfa())
  WITH CHECK (public.is_admin_mfa());

DROP POLICY IF EXISTS "subjects_delete_admin" ON public.subjects;
CREATE POLICY "subjects_delete_admin"
  ON public.subjects FOR DELETE
  TO authenticated
  USING (public.is_admin_mfa());

-- chapters: Authenticated read; Teacher/Admin write
DROP POLICY IF EXISTS "chapters_select_authenticated" ON public.chapters;
CREATE POLICY "chapters_select_authenticated"
  ON public.chapters FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "chapters_insert_staff" ON public.chapters;
CREATE POLICY "chapters_insert_staff"
  ON public.chapters FOR INSERT
  TO authenticated
  WITH CHECK (public.is_teacher_or_admin());

DROP POLICY IF EXISTS "chapters_update_staff" ON public.chapters;
CREATE POLICY "chapters_update_staff"
  ON public.chapters FOR UPDATE
  TO authenticated
  USING (public.is_teacher_or_admin())
  WITH CHECK (public.is_teacher_or_admin());

DROP POLICY IF EXISTS "chapters_delete_staff" ON public.chapters;
CREATE POLICY "chapters_delete_staff"
  ON public.chapters FOR DELETE
  TO authenticated
  USING (public.is_teacher_or_admin());

-- glossary_terms: Authenticated read; Teacher/Admin write
DROP POLICY IF EXISTS "glossary_select_authenticated" ON public.glossary_terms;
CREATE POLICY "glossary_select_authenticated"
  ON public.glossary_terms FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "glossary_insert_staff" ON public.glossary_terms;
CREATE POLICY "glossary_insert_staff"
  ON public.glossary_terms FOR INSERT
  TO authenticated
  WITH CHECK (public.is_teacher_or_admin());

DROP POLICY IF EXISTS "glossary_update_staff" ON public.glossary_terms;
CREATE POLICY "glossary_update_staff"
  ON public.glossary_terms FOR UPDATE
  TO authenticated
  USING (public.is_teacher_or_admin())
  WITH CHECK (public.is_teacher_or_admin());

DROP POLICY IF EXISTS "glossary_delete_staff" ON public.glossary_terms;
CREATE POLICY "glossary_delete_staff"
  ON public.glossary_terms FOR DELETE
  TO authenticated
  USING (public.is_teacher_or_admin());

-- flashcards
DROP POLICY IF EXISTS "flashcards_select_visible" ON public.flashcards;
CREATE POLICY "flashcards_select_visible"
  ON public.flashcards FOR SELECT
  TO authenticated
  USING (
    is_public = true
    OR user_id = (SELECT auth.uid())
    OR public.is_teacher_or_admin()
  );

DROP POLICY IF EXISTS "flashcards_insert_own_or_staff" ON public.flashcards;
CREATE POLICY "flashcards_insert_own_or_staff"
  ON public.flashcards FOR INSERT
  TO authenticated
  WITH CHECK (
    (user_id = (SELECT auth.uid()) AND is_public = false)
    OR (public.is_teacher_or_admin() AND (user_id IS NULL OR user_id = (SELECT auth.uid())))
  );

DROP POLICY IF EXISTS "flashcards_update_own_or_staff" ON public.flashcards;
CREATE POLICY "flashcards_update_own_or_staff"
  ON public.flashcards FOR UPDATE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (is_public = true AND public.is_teacher_or_admin())
  )
  WITH CHECK (
    (user_id = (SELECT auth.uid()) AND is_public = false)
    OR public.is_teacher_or_admin()
  );

DROP POLICY IF EXISTS "flashcards_delete_own_or_staff" ON public.flashcards;
CREATE POLICY "flashcards_delete_own_or_staff"
  ON public.flashcards FOR DELETE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (is_public = true AND public.is_teacher_or_admin())
  );

-- flashcard_reviews, document_bookmarks, document_notes, personal_notes
DROP POLICY IF EXISTS "flashcard_reviews_all_own" ON public.flashcard_reviews;
CREATE POLICY "flashcard_reviews_all_own"
  ON public.flashcard_reviews FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "document_bookmarks_all_own" ON public.document_bookmarks;
CREATE POLICY "document_bookmarks_all_own"
  ON public.document_bookmarks FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "document_notes_all_own" ON public.document_notes;
CREATE POLICY "document_notes_all_own"
  ON public.document_notes FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "personal_notes_all_own" ON public.personal_notes;
CREATE POLICY "personal_notes_all_own"
  ON public.personal_notes FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- study_documents
DROP POLICY IF EXISTS "study_documents_select_visible" ON public.study_documents;
CREATE POLICY "study_documents_select_visible"
  ON public.study_documents FOR SELECT
  TO authenticated
  USING (
    is_public = true
    OR uploaded_by = (SELECT auth.uid())
    OR public.is_teacher_or_admin()
  );

DROP POLICY IF EXISTS "study_documents_insert_own" ON public.study_documents;
CREATE POLICY "study_documents_insert_own"
  ON public.study_documents FOR INSERT
  TO authenticated
  WITH CHECK (uploaded_by = (SELECT auth.uid()));

DROP POLICY IF EXISTS "study_documents_update_own_or_admin" ON public.study_documents;
CREATE POLICY "study_documents_update_own_or_admin"
  ON public.study_documents FOR UPDATE
  TO authenticated
  USING (uploaded_by = (SELECT auth.uid()) OR public.is_admin_mfa())
  WITH CHECK (uploaded_by = (SELECT auth.uid()) OR public.is_admin_mfa());

DROP POLICY IF EXISTS "study_documents_delete_own_or_admin" ON public.study_documents;
CREATE POLICY "study_documents_delete_own_or_admin"
  ON public.study_documents FOR DELETE
  TO authenticated
  USING (uploaded_by = (SELECT auth.uid()) OR public.is_admin_mfa());


-- ----------------------------------------------------------------------------
-- SOURCE: supabase\migrations\0003_questions_exams.sql
-- ----------------------------------------------------------------------------
-- ============================================================================
-- Migration 0003: Question Bank, Protected Solutions, Exams & Anti-Tamper RLS
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL,
  source_document_id UUID REFERENCES public.study_documents(id) ON DELETE SET NULL,
  question_type TEXT NOT NULL CHECK (
    question_type IN (
      'single_choice',
      'multiple_choice',
      'true_false',
      'fill_blank',
      'essay',
      'case_study',
      'image_based',
      'formula_based'
    )
  ),
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('draft', 'pending_ai', 'approved', 'archived')),
  stem TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  media_path TEXT,
  formula_latex TEXT,
  case_context TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  content_hash TEXT NOT NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1:1 protected answer key table (zero student SELECT policy)
CREATE TABLE IF NOT EXISTS public.question_solutions (
  question_id UUID PRIMARY KEY REFERENCES public.questions(id) ON DELETE CASCADE,
  correct_answer JSONB NOT NULL,
  explanation TEXT NOT NULL DEFAULT '',
  knowledge_points TEXT[] NOT NULL DEFAULT '{}'::text[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.question_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.question_bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.question_error_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  exam_area TEXT NOT NULL CHECK (exam_area IN ('tp1', 'tp2', 'tp3', 'final')),
  title TEXT NOT NULL,
  description TEXT,
  chapter_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  question_count INT NOT NULL CHECK (question_count BETWEEN 1 AND 200),
  duration_minutes INT NOT NULL CHECK (duration_minutes BETWEEN 1 AND 300),
  passing_score NUMERIC(5, 2) NOT NULL DEFAULT 5.00 CHECK (passing_score >= 0 AND passing_score <= 10),
  difficulty TEXT NOT NULL DEFAULT 'mixed' CHECK (difficulty IN ('mixed', 'easy', 'medium', 'hard')),
  shuffle_questions BOOLEAN NOT NULL DEFAULT true,
  shuffle_options BOOLEAN NOT NULL DEFAULT true,
  max_attempts INT CHECK (max_attempts IS NULL OR max_attempts >= 1),
  answer_display_mode TEXT NOT NULL DEFAULT 'after_submit' CHECK (answer_display_mode IN ('after_submit', 'immediate', 'after_close')),
  exam_mode TEXT NOT NULL DEFAULT 'exam' CHECK (exam_mode IN ('practice', 'exam')),
  auto_submit_on_timeout BOOLEAN NOT NULL DEFAULT true,
  open_at TIMESTAMPTZ,
  close_at TIMESTAMPTZ,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.exam_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  order_index INT NOT NULL DEFAULT 0,
  points NUMERIC(5, 2) NOT NULL DEFAULT 1.00 CHECK (points > 0),
  UNIQUE (exam_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.exam_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('practice', 'exam')),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'graded', 'expired')),
  question_order UUID[] NOT NULL DEFAULT '{}'::uuid[],
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  graded_at TIMESTAMPTZ,
  score NUMERIC(5, 2),
  max_score NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
  correct_count INT NOT NULL DEFAULT 0,
  total_questions INT NOT NULL DEFAULT 0,
  passed BOOLEAN,
  is_graded BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.exam_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  selected_answer JSONB,
  text_answer TEXT,
  is_flagged BOOLEAN NOT NULL DEFAULT false,
  is_correct BOOLEAN,
  points_awarded NUMERIC(5, 2) NOT NULL DEFAULT 0,
  answered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (attempt_id, question_id)
);

-- Link personal_notes.linked_question_id -> questions(id)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'personal_notes_linked_question_id_fkey'
  ) THEN
    ALTER TABLE public.personal_notes
      ADD CONSTRAINT personal_notes_linked_question_id_fkey
      FOREIGN KEY (linked_question_id)
      REFERENCES public.questions(id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_questions_filter
  ON public.questions(subject_id, chapter_id, status, question_type, difficulty);
CREATE INDEX IF NOT EXISTS idx_questions_content_hash
  ON public.questions(content_hash);
CREATE INDEX IF NOT EXISTS idx_questions_tags_gin
  ON public.questions USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_exams_subject_area
  ON public.exams(subject_id, exam_area, is_published);
CREATE INDEX IF NOT EXISTS idx_exam_questions_exam_order
  ON public.exam_questions(exam_id, order_index);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_user_exam
  ON public.exam_attempts(user_id, exam_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_exam_answers_attempt
  ON public.exam_answers(attempt_id);
CREATE INDEX IF NOT EXISTS idx_question_error_reports_status
  ON public.question_error_reports(status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. Anti-Tamper & Updated-At Triggers
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_exam_attempt_grading()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (
    coalesce(current_setting('econ_study.grading_context', true) = 'server_grader', false)
    OR coalesce(current_setting('role', true) = 'service_role', false)
    OR current_user IN ('postgres', 'supabase_admin')
    OR (SELECT auth.uid()) IS NULL
  ) THEN
    IF (
      NEW.score IS DISTINCT FROM OLD.score
      OR NEW.max_score IS DISTINCT FROM OLD.max_score
      OR NEW.correct_count IS DISTINCT FROM OLD.correct_count
      OR NEW.total_questions IS DISTINCT FROM OLD.total_questions
      OR NEW.passed IS DISTINCT FROM OLD.passed
      OR NEW.is_graded IS DISTINCT FROM OLD.is_graded
      OR NEW.graded_at IS DISTINCT FROM OLD.graded_at
      OR NEW.submitted_at IS DISTINCT FROM OLD.submitted_at
      OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
      OR NEW.question_order IS DISTINCT FROM OLD.question_order
      OR NEW.exam_id IS DISTINCT FROM OLD.exam_id
      OR NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.mode IS DISTINCT FROM OLD.mode
      OR NEW.started_at IS DISTINCT FROM OLD.started_at
      OR NEW.status IS DISTINCT FROM OLD.status
    ) THEN
      RAISE EXCEPTION 'Không được phép chỉnh sửa điểm hoặc thông tin chấm thi từ phía client.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_exam_answer_grading()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (
    coalesce(current_setting('econ_study.grading_context', true) = 'server_grader', false)
    OR coalesce(current_setting('role', true) = 'service_role', false)
    OR current_user IN ('postgres', 'supabase_admin')
    OR (SELECT auth.uid()) IS NULL
  ) THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.is_correct IS NOT NULL OR coalesce(NEW.points_awarded, 0) <> 0 THEN
        RAISE EXCEPTION 'Không được phép đặt kết quả đúng/sai hoặc điểm câu trả lời từ phía client.'
          USING ERRCODE = '42501';
      END IF;
      NEW.is_correct := NULL;
      NEW.points_awarded := 0;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.is_correct IS DISTINCT FROM OLD.is_correct
         OR NEW.points_awarded IS DISTINCT FROM OLD.points_awarded THEN
        RAISE EXCEPTION 'Không được phép sửa kết quả đúng/sai hoặc điểm câu trả lời từ phía client.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_questions_updated_at ON public.questions;
CREATE TRIGGER trg_questions_updated_at
  BEFORE UPDATE ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_question_solutions_updated_at ON public.question_solutions;
CREATE TRIGGER trg_question_solutions_updated_at
  BEFORE UPDATE ON public.question_solutions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_question_error_reports_updated_at ON public.question_error_reports;
CREATE TRIGGER trg_question_error_reports_updated_at
  BEFORE UPDATE ON public.question_error_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_exams_updated_at ON public.exams;
CREATE TRIGGER trg_exams_updated_at
  BEFORE UPDATE ON public.exams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_exam_attempts_updated_at ON public.exam_attempts;
CREATE TRIGGER trg_exam_attempts_updated_at
  BEFORE UPDATE ON public.exam_attempts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_exam_attempts_guard ON public.exam_attempts;
CREATE TRIGGER trg_exam_attempts_guard
  BEFORE UPDATE ON public.exam_attempts
  FOR EACH ROW EXECUTE FUNCTION public.guard_exam_attempt_grading();

DROP TRIGGER IF EXISTS trg_exam_answers_updated_at ON public.exam_answers;
CREATE TRIGGER trg_exam_answers_updated_at
  BEFORE UPDATE ON public.exam_answers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_exam_answers_guard ON public.exam_answers;
CREATE TRIGGER trg_exam_answers_guard
  BEFORE INSERT OR UPDATE ON public.exam_answers
  FOR EACH ROW EXECUTE FUNCTION public.guard_exam_answer_grading();

-- ----------------------------------------------------------------------------
-- 3. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_solutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_error_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_answers ENABLE ROW LEVEL SECURITY;

-- questions: Students see approved only; Staff see & write all
DROP POLICY IF EXISTS "questions_select_approved_or_staff" ON public.questions;
CREATE POLICY "questions_select_approved_or_staff"
  ON public.questions FOR SELECT
  TO authenticated
  USING (status = 'approved' OR public.is_teacher_or_admin());

DROP POLICY IF EXISTS "questions_insert_staff" ON public.questions;
CREATE POLICY "questions_insert_staff"
  ON public.questions FOR INSERT
  TO authenticated
  WITH CHECK (public.is_teacher_or_admin());

DROP POLICY IF EXISTS "questions_update_staff" ON public.questions;
CREATE POLICY "questions_update_staff"
  ON public.questions FOR UPDATE
  TO authenticated
  USING (public.is_teacher_or_admin())
  WITH CHECK (public.is_teacher_or_admin());

DROP POLICY IF EXISTS "questions_delete_staff" ON public.questions;
CREATE POLICY "questions_delete_staff"
  ON public.questions FOR DELETE
  TO authenticated
  USING (public.is_teacher_or_admin());

-- question_solutions: ZERO student policy; Teacher/Admin ONLY
DROP POLICY IF EXISTS "question_solutions_staff_all" ON public.question_solutions;
CREATE POLICY "question_solutions_staff_all"
  ON public.question_solutions FOR ALL
  TO authenticated
  USING (public.is_teacher_or_admin())
  WITH CHECK (public.is_teacher_or_admin());

-- question_favorites & question_bookmarks
DROP POLICY IF EXISTS "question_favorites_all_own" ON public.question_favorites;
CREATE POLICY "question_favorites_all_own"
  ON public.question_favorites FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "question_bookmarks_all_own" ON public.question_bookmarks;
CREATE POLICY "question_bookmarks_all_own"
  ON public.question_bookmarks FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- question_error_reports
DROP POLICY IF EXISTS "question_error_reports_select" ON public.question_error_reports;
CREATE POLICY "question_error_reports_select"
  ON public.question_error_reports FOR SELECT
  TO authenticated
  USING (reporter_id = (SELECT auth.uid()) OR public.is_teacher_or_admin());

DROP POLICY IF EXISTS "question_error_reports_insert" ON public.question_error_reports;
CREATE POLICY "question_error_reports_insert"
  ON public.question_error_reports FOR INSERT
  TO authenticated
  WITH CHECK (reporter_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "question_error_reports_update_staff" ON public.question_error_reports;
CREATE POLICY "question_error_reports_update_staff"
  ON public.question_error_reports FOR UPDATE
  TO authenticated
  USING (public.is_teacher_or_admin())
  WITH CHECK (public.is_teacher_or_admin());

DROP POLICY IF EXISTS "question_error_reports_delete_staff" ON public.question_error_reports;
CREATE POLICY "question_error_reports_delete_staff"
  ON public.question_error_reports FOR DELETE
  TO authenticated
  USING (public.is_teacher_or_admin());

-- exams
DROP POLICY IF EXISTS "exams_select_published_or_staff" ON public.exams;
CREATE POLICY "exams_select_published_or_staff"
  ON public.exams FOR SELECT
  TO authenticated
  USING (is_published = true OR public.is_teacher_or_admin());

DROP POLICY IF EXISTS "exams_insert_staff" ON public.exams;
CREATE POLICY "exams_insert_staff"
  ON public.exams FOR INSERT
  TO authenticated
  WITH CHECK (public.is_teacher_or_admin());

DROP POLICY IF EXISTS "exams_update_staff" ON public.exams;
CREATE POLICY "exams_update_staff"
  ON public.exams FOR UPDATE
  TO authenticated
  USING (public.is_teacher_or_admin())
  WITH CHECK (public.is_teacher_or_admin());

DROP POLICY IF EXISTS "exams_delete_staff" ON public.exams;
CREATE POLICY "exams_delete_staff"
  ON public.exams FOR DELETE
  TO authenticated
  USING (public.is_teacher_or_admin());

-- exam_questions
DROP POLICY IF EXISTS "exam_questions_select_visible" ON public.exam_questions;
CREATE POLICY "exam_questions_select_visible"
  ON public.exam_questions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.exams e
      WHERE e.id = exam_id
        AND (e.is_published = true OR public.is_teacher_or_admin())
    )
  );

DROP POLICY IF EXISTS "exam_questions_write_staff" ON public.exam_questions;
CREATE POLICY "exam_questions_write_staff"
  ON public.exam_questions FOR ALL
  TO authenticated
  USING (public.is_teacher_or_admin())
  WITH CHECK (public.is_teacher_or_admin());

-- exam_attempts: NO direct client INSERT policy (created exclusively via start_exam_attempt RPC)
DROP POLICY IF EXISTS "exam_attempts_select_own_or_admin" ON public.exam_attempts;
CREATE POLICY "exam_attempts_select_own_or_admin"
  ON public.exam_attempts FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin_mfa());

DROP POLICY IF EXISTS "exam_attempts_update_own_in_progress" ON public.exam_attempts;
CREATE POLICY "exam_attempts_update_own_in_progress"
  ON public.exam_attempts FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()) AND status = 'in_progress')
  WITH CHECK (user_id = (SELECT auth.uid()));

-- exam_answers: Only while parent attempt is in_progress and owned by caller
DROP POLICY IF EXISTS "exam_answers_select_own_or_admin" ON public.exam_answers;
CREATE POLICY "exam_answers_select_own_or_admin"
  ON public.exam_answers FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.exam_attempts ea
      WHERE ea.id = attempt_id
        AND (ea.user_id = (SELECT auth.uid()) OR public.is_admin_mfa())
    )
  );

DROP POLICY IF EXISTS "exam_answers_insert_own_in_progress" ON public.exam_answers;
CREATE POLICY "exam_answers_insert_own_in_progress"
  ON public.exam_answers FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.exam_attempts ea
      WHERE ea.id = attempt_id
        AND ea.user_id = (SELECT auth.uid())
        AND ea.status = 'in_progress'
        AND (ea.expires_at IS NULL OR now() <= ea.expires_at + interval '30 seconds')
    )
  );

DROP POLICY IF EXISTS "exam_answers_update_own_in_progress" ON public.exam_answers;
CREATE POLICY "exam_answers_update_own_in_progress"
  ON public.exam_answers FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.exam_attempts ea
      WHERE ea.id = attempt_id
        AND ea.user_id = (SELECT auth.uid())
        AND ea.status = 'in_progress'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.exam_attempts ea
      WHERE ea.id = attempt_id
        AND ea.user_id = (SELECT auth.uid())
        AND ea.status = 'in_progress'
        AND (ea.expires_at IS NULL OR now() <= ea.expires_at + interval '30 seconds')
    )
  );


-- ----------------------------------------------------------------------------
-- SOURCE: supabase\migrations\0004_workspace_music_gamification.sql
-- ----------------------------------------------------------------------------
-- ============================================================================
-- Migration 0004: Study Workspace, Timer, Planner, Gamification & Music
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL,
  mode TEXT NOT NULL CHECK (mode IN ('pomodoro', 'stopwatch', 'countdown', 'free')),
  goal_text TEXT,
  post_session_note TEXT,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  duration_seconds INT NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  laps JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.timer_states (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'pomodoro' CHECK (mode IN ('pomodoro', 'stopwatch', 'countdown')),
  status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'running', 'paused')),
  phase TEXT NOT NULL DEFAULT 'focus' CHECK (phase IN ('focus', 'break')),
  started_at TIMESTAMPTZ,
  paused_at TIMESTAMPTZ,
  accumulated_ms BIGINT NOT NULL DEFAULT 0 CHECK (accumulated_ms >= 0),
  target_ms BIGINT NOT NULL DEFAULT 1500000 CHECK (target_ms >= 0),
  pomodoro_focus_ms BIGINT NOT NULL DEFAULT 1500000 CHECK (pomodoro_focus_ms > 0),
  pomodoro_break_ms BIGINT NOT NULL DEFAULT 300000 CHECK (pomodoro_break_ms > 0),
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL,
  goal_text TEXT,
  laps JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.study_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  goal_type TEXT NOT NULL CHECK (goal_type IN ('daily', 'weekly', 'exam', 'custom')),
  target_value NUMERIC(10, 2) NOT NULL CHECK (target_value > 0),
  current_value NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (current_value >= 0),
  unit TEXT NOT NULL DEFAULT 'minutes',
  due_date DATE,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.planner_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  exam_id UUID REFERENCES public.exams(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('study', 'exam', 'deadline', 'review')),
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ,
  description TEXT,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.study_streaks (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  current_streak INT NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  longest_streak INT NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
  last_study_date DATE,
  total_study_minutes INT NOT NULL DEFAULT 0 CHECK (total_study_minutes >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.achievement_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL,
  criteria_type TEXT NOT NULL,
  criteria_value INT NOT NULL CHECK (criteria_value >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  badge_id UUID NOT NULL REFERENCES public.achievement_badges(id) ON DELETE CASCADE,
  earned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, badge_id)
);

CREATE TABLE IF NOT EXISTS public.music_tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  artist TEXT,
  genre TEXT NOT NULL DEFAULT 'Lofi',
  source_type TEXT NOT NULL CHECK (source_type IN ('storage', 'direct_url')),
  storage_path TEXT,
  direct_url TEXT,
  cover_path TEXT,
  media_kind TEXT NOT NULL DEFAULT 'audio' CHECK (media_kind IN ('audio', 'video_audio_only')),
  audio_only BOOLEAN NOT NULL DEFAULT true,
  mime_type TEXT,
  duration_seconds INT CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (source_type = 'storage' AND storage_path IS NOT NULL)
    OR (source_type = 'direct_url' AND direct_url IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.music_playlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.music_playlist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  playlist_id UUID NOT NULL REFERENCES public.music_playlists(id) ON DELETE CASCADE,
  track_id UUID NOT NULL REFERENCES public.music_tracks(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  UNIQUE (playlist_id, track_id)
);

CREATE TABLE IF NOT EXISTS public.ambient_sounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('storage', 'direct_url')),
  storage_path TEXT,
  direct_url TEXT,
  icon TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (source_type = 'storage' AND storage_path IS NOT NULL)
    OR (source_type = 'direct_url' AND direct_url IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.user_music_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  current_track_id UUID REFERENCES public.music_tracks(id) ON DELETE SET NULL,
  current_playlist_id UUID REFERENCES public.music_playlists(id) ON DELETE SET NULL,
  volume NUMERIC(3, 2) NOT NULL DEFAULT 0.60 CHECK (volume BETWEEN 0 AND 1),
  is_muted BOOLEAN NOT NULL DEFAULT false,
  shuffle_enabled BOOLEAN NOT NULL DEFAULT false,
  repeat_mode TEXT NOT NULL DEFAULT 'off' CHECK (repeat_mode IN ('off', 'one', 'all')),
  position_seconds NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (position_seconds >= 0),
  ambient_mix JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_study_sessions_user_started ON public.study_sessions(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_study_goals_user_due ON public.study_goals(user_id, is_completed, due_date);
CREATE INDEX IF NOT EXISTS idx_planner_events_user_start ON public.planner_events(user_id, start_at);
CREATE INDEX IF NOT EXISTS idx_user_badges_user ON public.user_badges(user_id, earned_at DESC);
CREATE INDEX IF NOT EXISTS idx_music_tracks_active_genre ON public.music_tracks(is_active, genre);
CREATE INDEX IF NOT EXISTS idx_music_playlists_user_public ON public.music_playlists(user_id, is_public);
CREATE INDEX IF NOT EXISTS idx_music_playlist_items_order ON public.music_playlist_items(playlist_id, position);
CREATE INDEX IF NOT EXISTS idx_ambient_sounds_active ON public.ambient_sounds(is_active, category);

-- Triggers for updated_at
DROP TRIGGER IF EXISTS trg_timer_states_updated_at ON public.timer_states;
CREATE TRIGGER trg_timer_states_updated_at
  BEFORE UPDATE ON public.timer_states
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_study_goals_updated_at ON public.study_goals;
CREATE TRIGGER trg_study_goals_updated_at
  BEFORE UPDATE ON public.study_goals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_planner_events_updated_at ON public.planner_events;
CREATE TRIGGER trg_planner_events_updated_at
  BEFORE UPDATE ON public.planner_events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_study_streaks_updated_at ON public.study_streaks;
CREATE TRIGGER trg_study_streaks_updated_at
  BEFORE UPDATE ON public.study_streaks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_music_tracks_updated_at ON public.music_tracks;
CREATE TRIGGER trg_music_tracks_updated_at
  BEFORE UPDATE ON public.music_tracks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_music_playlists_updated_at ON public.music_playlists;
CREATE TRIGGER trg_music_playlists_updated_at
  BEFORE UPDATE ON public.music_playlists
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_ambient_sounds_updated_at ON public.ambient_sounds;
CREATE TRIGGER trg_ambient_sounds_updated_at
  BEFORE UPDATE ON public.ambient_sounds
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_user_music_preferences_updated_at ON public.user_music_preferences;
CREATE TRIGGER trg_user_music_preferences_updated_at
  BEFORE UPDATE ON public.user_music_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timer_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievement_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_playlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_playlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ambient_sounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_music_preferences ENABLE ROW LEVEL SECURITY;

-- User-owned tables
DROP POLICY IF EXISTS "study_sessions_all_own" ON public.study_sessions;
CREATE POLICY "study_sessions_all_own"
  ON public.study_sessions FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "timer_states_all_own" ON public.timer_states;
CREATE POLICY "timer_states_all_own"
  ON public.timer_states FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "study_goals_all_own" ON public.study_goals;
CREATE POLICY "study_goals_all_own"
  ON public.study_goals FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "planner_events_all_own" ON public.planner_events;
CREATE POLICY "planner_events_all_own"
  ON public.planner_events FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "study_streaks_all_own" ON public.study_streaks;
CREATE POLICY "study_streaks_all_own"
  ON public.study_streaks FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_badges_all_own" ON public.user_badges;
CREATE POLICY "user_badges_all_own"
  ON public.user_badges FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_music_preferences_all_own" ON public.user_music_preferences;
CREATE POLICY "user_music_preferences_all_own"
  ON public.user_music_preferences FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- achievement_badges
DROP POLICY IF EXISTS "achievement_badges_select_authenticated" ON public.achievement_badges;
CREATE POLICY "achievement_badges_select_authenticated"
  ON public.achievement_badges FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "achievement_badges_write_admin" ON public.achievement_badges;
CREATE POLICY "achievement_badges_write_admin"
  ON public.achievement_badges FOR ALL
  TO authenticated
  USING (public.is_admin_mfa())
  WITH CHECK (public.is_admin_mfa());

-- music_tracks & ambient_sounds
DROP POLICY IF EXISTS "music_tracks_select_active_or_admin" ON public.music_tracks;
CREATE POLICY "music_tracks_select_active_or_admin"
  ON public.music_tracks FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_admin_mfa());

DROP POLICY IF EXISTS "music_tracks_insert_admin" ON public.music_tracks;
CREATE POLICY "music_tracks_insert_admin"
  ON public.music_tracks FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_mfa());

DROP POLICY IF EXISTS "music_tracks_update_admin" ON public.music_tracks;
CREATE POLICY "music_tracks_update_admin"
  ON public.music_tracks FOR UPDATE
  TO authenticated
  USING (public.is_admin_mfa())
  WITH CHECK (public.is_admin_mfa());

DROP POLICY IF EXISTS "music_tracks_delete_admin" ON public.music_tracks;
CREATE POLICY "music_tracks_delete_admin"
  ON public.music_tracks FOR DELETE
  TO authenticated
  USING (public.is_admin_mfa());

DROP POLICY IF EXISTS "ambient_sounds_select_active_or_admin" ON public.ambient_sounds;
CREATE POLICY "ambient_sounds_select_active_or_admin"
  ON public.ambient_sounds FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_admin_mfa());

DROP POLICY IF EXISTS "ambient_sounds_insert_admin" ON public.ambient_sounds;
CREATE POLICY "ambient_sounds_insert_admin"
  ON public.ambient_sounds FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_mfa());

DROP POLICY IF EXISTS "ambient_sounds_update_admin" ON public.ambient_sounds;
CREATE POLICY "ambient_sounds_update_admin"
  ON public.ambient_sounds FOR UPDATE
  TO authenticated
  USING (public.is_admin_mfa())
  WITH CHECK (public.is_admin_mfa());

DROP POLICY IF EXISTS "ambient_sounds_delete_admin" ON public.ambient_sounds;
CREATE POLICY "ambient_sounds_delete_admin"
  ON public.ambient_sounds FOR DELETE
  TO authenticated
  USING (public.is_admin_mfa());

-- music_playlists
DROP POLICY IF EXISTS "music_playlists_select_visible" ON public.music_playlists;
CREATE POLICY "music_playlists_select_visible"
  ON public.music_playlists FOR SELECT
  TO authenticated
  USING (
    (user_id IS NULL AND is_public = true)
    OR user_id = (SELECT auth.uid())
    OR public.is_admin_mfa()
  );

DROP POLICY IF EXISTS "music_playlists_insert_own_or_admin" ON public.music_playlists;
CREATE POLICY "music_playlists_insert_own_or_admin"
  ON public.music_playlists FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR public.is_admin_mfa()
  );

DROP POLICY IF EXISTS "music_playlists_update_own_or_admin" ON public.music_playlists;
CREATE POLICY "music_playlists_update_own_or_admin"
  ON public.music_playlists FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin_mfa())
  WITH CHECK (user_id = (SELECT auth.uid()) OR public.is_admin_mfa());

DROP POLICY IF EXISTS "music_playlists_delete_own_or_admin" ON public.music_playlists;
CREATE POLICY "music_playlists_delete_own_or_admin"
  ON public.music_playlists FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin_mfa());

-- music_playlist_items
DROP POLICY IF EXISTS "music_playlist_items_select_visible" ON public.music_playlist_items;
CREATE POLICY "music_playlist_items_select_visible"
  ON public.music_playlist_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.music_playlists mp
      WHERE mp.id = playlist_id
        AND (
          (mp.user_id IS NULL AND mp.is_public = true)
          OR mp.user_id = (SELECT auth.uid())
          OR public.is_admin_mfa()
        )
    )
  );

DROP POLICY IF EXISTS "music_playlist_items_insert_own_or_admin" ON public.music_playlist_items;
CREATE POLICY "music_playlist_items_insert_own_or_admin"
  ON public.music_playlist_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.music_playlists mp
      WHERE mp.id = playlist_id
        AND (mp.user_id = (SELECT auth.uid()) OR public.is_admin_mfa())
    )
  );

DROP POLICY IF EXISTS "music_playlist_items_update_own_or_admin" ON public.music_playlist_items;
CREATE POLICY "music_playlist_items_update_own_or_admin"
  ON public.music_playlist_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.music_playlists mp
      WHERE mp.id = playlist_id
        AND (mp.user_id = (SELECT auth.uid()) OR public.is_admin_mfa())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.music_playlists mp
      WHERE mp.id = playlist_id
        AND (mp.user_id = (SELECT auth.uid()) OR public.is_admin_mfa())
    )
  );

DROP POLICY IF EXISTS "music_playlist_items_delete_own_or_admin" ON public.music_playlist_items;
CREATE POLICY "music_playlist_items_delete_own_or_admin"
  ON public.music_playlist_items FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.music_playlists mp
      WHERE mp.id = playlist_id
        AND (mp.user_id = (SELECT auth.uid()) OR public.is_admin_mfa())
    )
  );


-- ----------------------------------------------------------------------------
-- SOURCE: supabase\migrations\0005_storage_buckets_policies.sql
-- ----------------------------------------------------------------------------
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


-- ----------------------------------------------------------------------------
-- SOURCE: supabase\migrations\0006_functions_and_rpcs.sql
-- ----------------------------------------------------------------------------
-- ============================================================================
-- Migration 0006: SECURITY DEFINER RPCs, Server Grading & Audit Triggers
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Canonical Answer Evaluation Helper (All 8 Question Types)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.evaluate_question_answer(
  p_question_type TEXT,
  p_correct_answer JSONB,
  p_selected_answer JSONB,
  p_text_answer TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_is_correct BOOLEAN := false;
  v_score_ratio NUMERIC := 0;
  v_needs_manual BOOLEAN := false;
  v_sel_str TEXT;
  v_cor_str TEXT;
  v_sel_norm TEXT;
  v_cor_norm TEXT;
  v_sel_arr TEXT[];
  v_cor_arr TEXT[];
  v_expr_sel TEXT;
  v_num NUMERIC;
  v_target NUMERIC;
  v_tol NUMERIC;
  v_raw TEXT;
  v_total_kw INT;
  v_matched_kw INT;
BEGIN
  IF p_correct_answer IS NULL THEN
    RETURN jsonb_build_object('is_correct', false, 'score_ratio', 0, 'needs_manual_review', false);
  END IF;

  CASE p_question_type
    WHEN 'single_choice' THEN
      v_sel_str := lower(trim(coalesce(p_selected_answer ->> 'value', p_text_answer, '')));
      v_cor_str := lower(trim(coalesce(p_correct_answer ->> 'value', '')));
      v_is_correct := (v_sel_str <> '' AND v_sel_str = v_cor_str);
      v_score_ratio := CASE WHEN v_is_correct THEN 1 ELSE 0 END;

    WHEN 'image_based' THEN
      IF p_correct_answer ? 'values' THEN
        SELECT coalesce(array_agg(DISTINCT lower(trim(x))), ARRAY[]::text[])
        INTO v_sel_arr
        FROM jsonb_array_elements_text(
          CASE WHEN jsonb_typeof(p_selected_answer -> 'values') = 'array'
            THEN p_selected_answer -> 'values'
            ELSE '[]'::jsonb
          END
        ) AS t(x)
        WHERE trim(x) <> '';

        SELECT coalesce(array_agg(DISTINCT lower(trim(x))), ARRAY[]::text[])
        INTO v_cor_arr
        FROM jsonb_array_elements_text(
          CASE WHEN jsonb_typeof(p_correct_answer -> 'values') = 'array'
            THEN p_correct_answer -> 'values'
            ELSE '[]'::jsonb
          END
        ) AS t(x)
        WHERE trim(x) <> '';

        v_is_correct := (
          cardinality(v_cor_arr) > 0
          AND cardinality(v_sel_arr) = cardinality(v_cor_arr)
          AND v_sel_arr @> v_cor_arr
          AND v_cor_arr @> v_sel_arr
        );
      ELSE
        v_sel_str := lower(trim(coalesce(p_selected_answer ->> 'value', p_text_answer, '')));
        v_cor_str := lower(trim(coalesce(p_correct_answer ->> 'value', '')));
        v_is_correct := (v_sel_str <> '' AND v_sel_str = v_cor_str);
      END IF;
      v_score_ratio := CASE WHEN v_is_correct THEN 1 ELSE 0 END;

    WHEN 'case_study' THEN
      IF p_correct_answer ? 'accepted' THEN
        v_raw := regexp_replace(lower(trim(coalesce(nullif(p_text_answer, ''), p_selected_answer ->> 'value', ''))), '\s+', ' ', 'g');
        v_is_correct := (
          v_raw <> ''
          AND EXISTS (
            SELECT 1
            FROM jsonb_array_elements_text(
              CASE WHEN jsonb_typeof(p_correct_answer -> 'accepted') = 'array'
                THEN p_correct_answer -> 'accepted'
                ELSE '[]'::jsonb
              END
            ) AS t(item)
            WHERE regexp_replace(lower(trim(item)), '\s+', ' ', 'g') = v_raw
          )
        );
      ELSIF p_correct_answer ? 'values' THEN
        SELECT coalesce(array_agg(DISTINCT lower(trim(x))), ARRAY[]::text[])
        INTO v_sel_arr
        FROM jsonb_array_elements_text(
          CASE WHEN jsonb_typeof(p_selected_answer -> 'values') = 'array'
            THEN p_selected_answer -> 'values'
            ELSE '[]'::jsonb
          END
        ) AS t(x)
        WHERE trim(x) <> '';

        SELECT coalesce(array_agg(DISTINCT lower(trim(x))), ARRAY[]::text[])
        INTO v_cor_arr
        FROM jsonb_array_elements_text(
          CASE WHEN jsonb_typeof(p_correct_answer -> 'values') = 'array'
            THEN p_correct_answer -> 'values'
            ELSE '[]'::jsonb
          END
        ) AS t(x)
        WHERE trim(x) <> '';

        v_is_correct := (
          cardinality(v_cor_arr) > 0
          AND cardinality(v_sel_arr) = cardinality(v_cor_arr)
          AND v_sel_arr @> v_cor_arr
          AND v_cor_arr @> v_sel_arr
        );
      ELSE
        v_sel_str := lower(trim(coalesce(p_selected_answer ->> 'value', p_text_answer, '')));
        v_cor_str := lower(trim(coalesce(p_correct_answer ->> 'value', '')));
        v_is_correct := (v_sel_str <> '' AND v_sel_str = v_cor_str);
      END IF;
      v_score_ratio := CASE WHEN v_is_correct THEN 1 ELSE 0 END;

    WHEN 'multiple_choice' THEN
      SELECT coalesce(array_agg(DISTINCT lower(trim(x))), ARRAY[]::text[])
      INTO v_sel_arr
      FROM jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(p_selected_answer -> 'values') = 'array'
          THEN p_selected_answer -> 'values'
          ELSE '[]'::jsonb
        END
      ) AS t(x)
      WHERE trim(x) <> '';

      SELECT coalesce(array_agg(DISTINCT lower(trim(x))), ARRAY[]::text[])
      INTO v_cor_arr
      FROM jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(p_correct_answer -> 'values') = 'array'
          THEN p_correct_answer -> 'values'
          ELSE '[]'::jsonb
        END
      ) AS t(x)
      WHERE trim(x) <> '';

      v_is_correct := (
        cardinality(v_cor_arr) > 0
        AND cardinality(v_sel_arr) = cardinality(v_cor_arr)
        AND v_sel_arr @> v_cor_arr
        AND v_cor_arr @> v_sel_arr
      );
      v_score_ratio := CASE WHEN v_is_correct THEN 1 ELSE 0 END;

    WHEN 'true_false' THEN
      v_sel_str := lower(trim(coalesce(p_selected_answer ->> 'value', p_text_answer, '')));
      v_cor_str := lower(trim(coalesce(p_correct_answer ->> 'value', '')));

      v_sel_norm := CASE
        WHEN v_sel_str IN ('true', 'đúng', 'dung', '1', 't', 'yes') THEN 'true'
        WHEN v_sel_str IN ('false', 'sai', '0', 'f', 'no') THEN 'false'
        ELSE NULL
      END;

      v_cor_norm := CASE
        WHEN v_cor_str IN ('true', 'đúng', 'dung', '1', 't', 'yes') THEN 'true'
        WHEN v_cor_str IN ('false', 'sai', '0', 'f', 'no') THEN 'false'
        ELSE NULL
      END;

      v_is_correct := (v_sel_norm IS NOT NULL AND v_cor_norm IS NOT NULL AND v_sel_norm = v_cor_norm);
      v_score_ratio := CASE WHEN v_is_correct THEN 1 ELSE 0 END;

    WHEN 'fill_blank' THEN
      v_raw := regexp_replace(lower(trim(coalesce(nullif(p_text_answer, ''), p_selected_answer ->> 'value', ''))), '\s+', ' ', 'g');
      v_is_correct := (
        v_raw <> ''
        AND EXISTS (
          SELECT 1
          FROM jsonb_array_elements_text(
            CASE WHEN jsonb_typeof(p_correct_answer -> 'accepted') = 'array'
              THEN p_correct_answer -> 'accepted'
              ELSE '[]'::jsonb
            END
          ) AS t(item)
          WHERE regexp_replace(lower(trim(item)), '\s+', ' ', 'g') = v_raw
        )
      );
      v_score_ratio := CASE WHEN v_is_correct THEN 1 ELSE 0 END;

    WHEN 'formula_based' THEN
      v_raw := coalesce(nullif(trim(p_text_answer), ''), trim(p_selected_answer ->> 'value'), '');
      v_expr_sel := regexp_replace(lower(v_raw), '\s+', '', 'g');

      IF v_expr_sel <> '' AND EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(
          CASE WHEN jsonb_typeof(p_correct_answer -> 'accepted') = 'array'
            THEN p_correct_answer -> 'accepted'
            ELSE '[]'::jsonb
          END
        ) AS t(item)
        WHERE regexp_replace(lower(item), '\s+', '', 'g') = v_expr_sel
      ) THEN
        v_is_correct := true;
      ELSIF (p_correct_answer ->> 'numeric_value') IS NOT NULL AND v_raw ~ '^\s*[-+]?\d+([.,]\d+)?\s*$' THEN
        v_num := replace(trim(v_raw), ',', '.')::numeric;
        v_target := (p_correct_answer ->> 'numeric_value')::numeric;
        v_tol := coalesce((p_correct_answer ->> 'tolerance')::numeric, 0.01);
        v_is_correct := (abs(v_num - v_target) <= v_tol);
      END IF;
      v_score_ratio := CASE WHEN v_is_correct THEN 1 ELSE 0 END;

    WHEN 'essay' THEN
      v_raw := lower(trim(coalesce(nullif(p_text_answer, ''), p_selected_answer ->> 'value', '')));
      SELECT count(*)
      INTO v_total_kw
      FROM jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(p_correct_answer -> 'keywords') = 'array'
          THEN p_correct_answer -> 'keywords'
          ELSE '[]'::jsonb
        END
      ) AS t(kw)
      WHERE trim(kw) <> '';

      IF v_total_kw > 0 THEN
        IF v_raw = '' THEN
          v_is_correct := false;
          v_score_ratio := 0;
        ELSE
          SELECT count(*)
          INTO v_matched_kw
          FROM jsonb_array_elements_text(
            CASE WHEN jsonb_typeof(p_correct_answer -> 'keywords') = 'array'
              THEN p_correct_answer -> 'keywords'
              ELSE '[]'::jsonb
            END
          ) AS t(kw)
          WHERE trim(kw) <> '' AND strpos(v_raw, lower(trim(kw))) > 0;

          v_score_ratio := round(v_matched_kw::numeric / v_total_kw::numeric, 4);
          v_is_correct := (v_score_ratio >= 0.5);
        END IF;
        v_needs_manual := false;
      ELSE
        v_is_correct := false;
        v_score_ratio := 0;
        v_needs_manual := true;
      END IF;

    ELSE
      v_is_correct := false;
      v_score_ratio := 0;
  END CASE;

  RETURN jsonb_build_object(
    'is_correct', v_is_correct,
    'score_ratio', v_score_ratio,
    'needs_manual_review', v_needs_manual
  );
END;
$$;

REVOKE ALL ON FUNCTION public.evaluate_question_answer(TEXT, JSONB, JSONB, TEXT) FROM PUBLIC;

-- ----------------------------------------------------------------------------
-- 2. Study Streak & Gamification Helper
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.update_study_streak(
  p_user_id UUID,
  p_minutes INT
)
RETURNS public.study_streaks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE;
  v_row public.study_streaks;
  v_add_minutes INT := greatest(0, coalesce(p_minutes, 0));
  v_new_streak INT;
  v_new_longest INT;
  v_new_total INT;
BEGIN
  IF NOT (
    current_setting('role', true) = 'service_role'
    OR current_setting('econ_study.grading_context', true) = 'server_grader'
    OR current_user IN ('postgres', 'supabase_admin')
    OR (SELECT auth.uid()) = p_user_id
  ) THEN
    RAISE EXCEPTION 'Không có quyền cập nhật chuỗi ngày học của người dùng khác.'
      USING ERRCODE = '42501';
  END IF;

  v_today := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;

  SELECT * INTO v_row
  FROM public.study_streaks
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    v_new_streak := CASE WHEN v_add_minutes > 0 THEN 1 ELSE 0 END;
    v_new_longest := v_new_streak;
    v_new_total := v_add_minutes;

    INSERT INTO public.study_streaks (
      user_id, current_streak, longest_streak, last_study_date, total_study_minutes
    )
    VALUES (
      p_user_id,
      v_new_streak,
      v_new_longest,
      CASE WHEN v_add_minutes > 0 THEN v_today ELSE NULL END,
      v_new_total
    )
    RETURNING * INTO v_row;
  ELSE
    v_new_total := v_row.total_study_minutes + v_add_minutes;

    IF v_row.last_study_date = v_today THEN
      v_new_streak := CASE WHEN v_row.current_streak = 0 AND v_add_minutes > 0 THEN 1 ELSE v_row.current_streak END;
    ELSIF v_row.last_study_date = (v_today - 1) THEN
      v_new_streak := CASE WHEN v_add_minutes > 0 THEN v_row.current_streak + 1 ELSE v_row.current_streak END;
    ELSE
      v_new_streak := CASE WHEN v_add_minutes > 0 THEN 1 ELSE 0 END;
    END IF;

    v_new_longest := greatest(v_row.longest_streak, v_new_streak);

    UPDATE public.study_streaks
    SET
      current_streak = v_new_streak,
      longest_streak = v_new_longest,
      last_study_date = CASE WHEN v_add_minutes > 0 THEN v_today ELSE last_study_date END,
      total_study_minutes = v_new_total,
      updated_at = now()
    WHERE user_id = p_user_id
    RETURNING * INTO v_row;
  END IF;

  -- Evaluate streak & study-minute achievement badges
  INSERT INTO public.user_badges (user_id, badge_id)
  SELECT p_user_id, ab.id
  FROM public.achievement_badges ab
  WHERE (ab.criteria_type = 'streak_days' AND v_row.current_streak >= ab.criteria_value)
     OR (ab.criteria_type = 'study_minutes' AND v_row.total_study_minutes >= ab.criteria_value)
  ON CONFLICT (user_id, badge_id) DO NOTHING;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.update_study_streak(UUID, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_study_streak(UUID, INT) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. Exam Lifecycle RPCs
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.start_exam_attempt(
  p_exam_id UUID,
  p_mode TEXT DEFAULT NULL
)
RETURNS public.exam_attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_suspended BOOLEAN;
  v_exam public.exams;
  v_mode TEXT;
  v_completed_count INT;
  v_question_ids UUID[];
  v_expires_at TIMESTAMPTZ;
  v_attempt public.exam_attempts;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Bạn cần đăng nhập để bắt đầu làm bài.' USING ERRCODE = '42501';
  END IF;

  SELECT p.is_suspended INTO v_suspended
  FROM public.profiles p
  WHERE p.id = v_uid;

  IF v_suspended IS NULL OR v_suspended = true THEN
    RAISE EXCEPTION 'Tài khoản không hợp lệ hoặc đang bị tạm khóa.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_exam
  FROM public.exams
  WHERE id = p_exam_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy đề thi.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_exam.is_published AND NOT public.is_teacher_or_admin() THEN
    RAISE EXCEPTION 'Đề thi hiện chưa được phát hành.' USING ERRCODE = '42501';
  END IF;

  IF v_exam.open_at IS NOT NULL AND now() < v_exam.open_at THEN
    RAISE EXCEPTION 'Chưa đến thời gian mở đề thi.' USING ERRCODE = '42501';
  END IF;

  IF v_exam.close_at IS NOT NULL AND now() > v_exam.close_at THEN
    RAISE EXCEPTION 'Đề thi đã đóng.' USING ERRCODE = '42501';
  END IF;

  v_mode := coalesce(nullif(trim(p_mode), ''), v_exam.exam_mode);
  IF v_mode NOT IN ('practice', 'exam') THEN
    RAISE EXCEPTION 'Chế độ làm bài không hợp lệ.' USING ERRCODE = '22023';
  END IF;

  IF v_exam.exam_mode = 'exam' AND v_mode = 'practice' THEN
    RAISE EXCEPTION 'Đề thi chính thức không cho phép mở ở chế độ luyện tập.' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text || ':' || p_exam_id::text));

  IF EXISTS (
    SELECT 1
    FROM public.exam_attempts ea
    WHERE ea.exam_id = p_exam_id
      AND ea.user_id = v_uid
      AND ea.status = 'in_progress'
      AND (ea.expires_at IS NULL OR now() <= ea.expires_at + interval '30 seconds')
  ) THEN
    RAISE EXCEPTION 'Bạn đang có một lượt làm bài chưa hoàn thành cho đề thi này. Vui lòng tiếp tục hoặc nộp lượt hiện tại trước.'
      USING ERRCODE = '42501';
  END IF;

  IF v_exam.max_attempts IS NOT NULL THEN
    SELECT count(*)
    INTO v_completed_count
    FROM public.exam_attempts ea
    WHERE ea.exam_id = p_exam_id
      AND ea.user_id = v_uid
      AND ea.status IN ('in_progress', 'submitted', 'graded', 'expired');

    IF v_completed_count >= v_exam.max_attempts THEN
      RAISE EXCEPTION 'Bạn đã đạt giới hạn số lần làm bài cho đề thi này.' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Prefer explicit exam_questions if configured
  SELECT array_agg(
    eq.question_id
    ORDER BY CASE WHEN v_exam.shuffle_questions THEN random() ELSE eq.order_index::double precision END
  )
  INTO v_question_ids
  FROM public.exam_questions eq
  JOIN public.questions q ON q.id = eq.question_id
  WHERE eq.exam_id = p_exam_id
    AND q.status = 'approved';

  -- Otherwise dynamically assemble from subject + admin-configured chapter_ids
  IF v_question_ids IS NULL OR cardinality(v_question_ids) = 0 THEN
    SELECT array_agg(sub.id)
    INTO v_question_ids
    FROM (
      SELECT q.id
      FROM public.questions q
      WHERE q.subject_id = v_exam.subject_id
        AND q.status = 'approved'
        AND (cardinality(v_exam.chapter_ids) = 0 OR q.chapter_id = ANY(v_exam.chapter_ids))
        AND (v_exam.difficulty = 'mixed' OR q.difficulty = v_exam.difficulty)
      ORDER BY CASE WHEN v_exam.shuffle_questions THEN random() ELSE 0 END, q.created_at ASC
      LIMIT v_exam.question_count
    ) sub;
  END IF;

  IF v_question_ids IS NULL OR cardinality(v_question_ids) = 0 THEN
    RAISE EXCEPTION 'Chưa có câu hỏi đạt chuẩn phù hợp với phạm vi chương của đề thi.' USING ERRCODE = 'P0002';
  END IF;

  v_expires_at := CASE
    WHEN v_mode = 'exam' THEN now() + make_interval(mins => v_exam.duration_minutes)
    ELSE NULL
  END;

  PERFORM set_config('econ_study.grading_context', 'server_grader', true);

  INSERT INTO public.exam_attempts (
    exam_id,
    user_id,
    mode,
    status,
    question_order,
    started_at,
    expires_at,
    max_score,
    total_questions
  )
  VALUES (
    p_exam_id,
    v_uid,
    v_mode,
    'in_progress',
    v_question_ids,
    now(),
    v_expires_at,
    10.00,
    cardinality(v_question_ids)
  )
  RETURNING * INTO v_attempt;

  RETURN v_attempt;
END;
$$;

REVOKE ALL ON FUNCTION public.start_exam_attempt(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_exam_attempt(UUID, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_exam_paper(
  p_attempt_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_attempt public.exam_attempts;
  v_exam public.exams;
  v_questions JSONB;
  v_answers JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Bạn cần đăng nhập.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy lượt làm bài.' USING ERRCODE = 'P0002';
  END IF;

  IF v_attempt.user_id <> v_uid AND NOT public.is_admin_mfa() THEN
    RAISE EXCEPTION 'Không có quyền truy cập lượt làm bài này.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_exam
  FROM public.exams
  WHERE id = v_attempt.exam_id;

  -- Never returns question_solutions (correct_answer / explanation)
  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', q.id,
      'subject_id', q.subject_id,
      'chapter_id', q.chapter_id,
      'question_type', q.question_type,
      'difficulty', q.difficulty,
      'stem', q.stem,
      'options', q.options,
      'media_path', q.media_path,
      'formula_latex', q.formula_latex,
      'case_context', q.case_context,
      'points', coalesce(eq.points, 1.00)
    )
    ORDER BY u.ord
  ), '[]'::jsonb)
  INTO v_questions
  FROM unnest(v_attempt.question_order) WITH ORDINALITY AS u(qid, ord)
  JOIN public.questions q ON q.id = u.qid
  LEFT JOIN public.exam_questions eq ON eq.exam_id = v_attempt.exam_id AND eq.question_id = q.id;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', ea.id,
      'question_id', ea.question_id,
      'selected_answer', ea.selected_answer,
      'text_answer', ea.text_answer,
      'is_flagged', ea.is_flagged,
      'answered_at', ea.answered_at
    )
  ), '[]'::jsonb)
  INTO v_answers
  FROM public.exam_answers ea
  WHERE ea.attempt_id = p_attempt_id;

  RETURN jsonb_build_object(
    'attempt', jsonb_build_object(
      'id', v_attempt.id,
      'exam_id', v_attempt.exam_id,
      'mode', v_attempt.mode,
      'status', v_attempt.status,
      'question_order', v_attempt.question_order,
      'started_at', v_attempt.started_at,
      'expires_at', v_attempt.expires_at,
      'max_score', v_attempt.max_score,
      'total_questions', v_attempt.total_questions
    ),
    'exam', jsonb_build_object(
      'id', v_exam.id,
      'subject_id', v_exam.subject_id,
      'exam_area', v_exam.exam_area,
      'title', v_exam.title,
      'description', v_exam.description,
      'duration_minutes', v_exam.duration_minutes,
      'passing_score', v_exam.passing_score,
      'shuffle_options', v_exam.shuffle_options,
      'answer_display_mode', v_exam.answer_display_mode,
      'exam_mode', v_exam.exam_mode,
      'auto_submit_on_timeout', v_exam.auto_submit_on_timeout
    ),
    'questions', v_questions,
    'answers', v_answers
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_exam_paper(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_exam_paper(UUID) TO authenticated;

-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.reveal_practice_answer(
  p_attempt_id UUID,
  p_question_id UUID,
  p_selected_answer JSONB DEFAULT NULL,
  p_text_answer TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_attempt public.exam_attempts;
  v_q public.questions;
  v_sol public.question_solutions;
  v_eval JSONB;
  v_is_correct BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Bạn cần đăng nhập.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id;

  IF NOT FOUND OR v_attempt.user_id <> v_uid THEN
    RAISE EXCEPTION 'Không tìm thấy lượt luyện tập hợp lệ.' USING ERRCODE = '42501';
  END IF;

  IF v_attempt.mode <> 'practice' THEN
    RAISE EXCEPTION 'Không thể xem đáp án tức thì trong chế độ thi chính thức.' USING ERRCODE = '42501';
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Lượt luyện tập đã kết thúc.' USING ERRCODE = '42501';
  END IF;

  IF NOT (p_question_id = ANY(v_attempt.question_order)) THEN
    RAISE EXCEPTION 'Câu hỏi không thuộc lượt làm bài này.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_q FROM public.questions WHERE id = p_question_id;
  SELECT * INTO v_sol FROM public.question_solutions WHERE question_id = p_question_id;

  v_eval := public.evaluate_question_answer(
    v_q.question_type,
    v_sol.correct_answer,
    p_selected_answer,
    p_text_answer
  );
  v_is_correct := coalesce((v_eval ->> 'is_correct')::boolean, false);

  PERFORM set_config('econ_study.grading_context', 'server_grader', true);

  INSERT INTO public.exam_answers (
    attempt_id, question_id, selected_answer, text_answer, is_correct, answered_at
  )
  VALUES (
    p_attempt_id, p_question_id, p_selected_answer, p_text_answer, v_is_correct, now()
  )
  ON CONFLICT (attempt_id, question_id) DO UPDATE SET
    selected_answer = EXCLUDED.selected_answer,
    text_answer = EXCLUDED.text_answer,
    is_correct = EXCLUDED.is_correct,
    answered_at = now(),
    updated_at = now();

  RETURN jsonb_build_object(
    'is_correct', v_is_correct,
    'needs_manual_review', coalesce((v_eval ->> 'needs_manual_review')::boolean, false),
    'correct_answer', v_sol.correct_answer,
    'explanation', coalesce(v_sol.explanation, ''),
    'knowledge_points', coalesce(v_sol.knowledge_points, '{}'::text[])
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reveal_practice_answer(UUID, UUID, JSONB, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reveal_practice_answer(UUID, UUID, JSONB, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.grade_exam_attempt(
  p_attempt_id UUID,
  p_caller_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller UUID := coalesce(p_caller_id, (SELECT auth.uid()));
  v_attempt public.exam_attempts;
  v_exam public.exams;
  v_rec RECORD;
  v_eval JSONB;
  v_is_correct BOOLEAN;
  v_ratio NUMERIC;
  v_awarded NUMERIC(5, 2);
  v_total_possible NUMERIC := 0;
  v_total_earned NUMERIC := 0;
  v_correct_count INT := 0;
  v_total_questions INT := 0;
  v_score NUMERIC(5, 2) := 0;
  v_passed BOOLEAN := false;
  v_needs_manual_review BOOLEAN := false;
  v_study_minutes INT := 1;
  v_exam_graded_count INT := 0;
BEGIN
  IF current_setting('role', true) <> 'service_role'
     AND current_user NOT IN ('postgres', 'supabase_admin') THEN
    IF (SELECT auth.uid()) IS NULL OR v_caller <> (SELECT auth.uid()) THEN
      RAISE EXCEPTION 'Không có quyền chấm điểm lượt làm bài này.' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT * INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy lượt làm bài.' USING ERRCODE = 'P0002';
  END IF;

  IF v_attempt.user_id <> v_caller THEN
    RAISE EXCEPTION 'Lượt làm bài không thuộc về người dùng này.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_exam
  FROM public.exams
  WHERE id = v_attempt.exam_id;

  -- Idempotent return if already graded
  IF v_attempt.is_graded = true OR v_attempt.status = 'graded' THEN
    RETURN jsonb_build_object(
      'attempt_id', v_attempt.id,
      'status', v_attempt.status,
      'score', v_attempt.score,
      'max_score', v_attempt.max_score,
      'correct_count', v_attempt.correct_count,
      'total_questions', v_attempt.total_questions,
      'passed', v_attempt.passed,
      'graded_at', v_attempt.graded_at,
      'needs_manual_review', false
    );
  END IF;

  IF v_attempt.status NOT IN ('in_progress', 'submitted') THEN
    RAISE EXCEPTION 'Trạng thái bài thi không thể chấm điểm.' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('econ_study.grading_context', 'server_grader', true);

  IF v_attempt.expires_at IS NOT NULL
     AND now() > v_attempt.expires_at + interval '30 seconds'
     AND NOT coalesce(v_exam.auto_submit_on_timeout, true) THEN
    UPDATE public.exam_attempts
    SET status = 'expired'
    WHERE id = p_attempt_id
      AND status = 'in_progress';

    RAISE EXCEPTION 'EXAM_EXPIRED: Đã quá thời gian làm bài và đề thi không bật tự động nộp.'
      USING ERRCODE = '42501';
  END IF;

  FOR v_rec IN
    SELECT
      q.id AS question_id,
      q.question_type,
      coalesce(eq.points, 1.00) AS max_points,
      qs.correct_answer,
      ea.selected_answer,
      ea.text_answer
    FROM unnest(v_attempt.question_order) WITH ORDINALITY AS u(qid, ord)
    JOIN public.questions q ON q.id = u.qid
    LEFT JOIN public.exam_questions eq ON eq.exam_id = v_attempt.exam_id AND eq.question_id = q.id
    LEFT JOIN public.question_solutions qs ON qs.question_id = q.id
    LEFT JOIN public.exam_answers ea ON ea.attempt_id = p_attempt_id AND ea.question_id = q.id
    ORDER BY u.ord
  LOOP
    v_total_questions := v_total_questions + 1;
    v_total_possible := v_total_possible + v_rec.max_points;

    v_eval := public.evaluate_question_answer(
      v_rec.question_type,
      v_rec.correct_answer,
      v_rec.selected_answer,
      v_rec.text_answer
    );

    v_is_correct := coalesce((v_eval ->> 'is_correct')::boolean, false);
    v_ratio := coalesce((v_eval ->> 'score_ratio')::numeric, 0);
    IF coalesce((v_eval ->> 'needs_manual_review')::boolean, false) THEN
      v_needs_manual_review := true;
    END IF;

    v_awarded := round(v_rec.max_points * v_ratio, 2);
    v_total_earned := v_total_earned + v_awarded;
    IF v_is_correct THEN
      v_correct_count := v_correct_count + 1;
    END IF;

    INSERT INTO public.exam_answers (
      attempt_id, question_id, selected_answer, text_answer, is_correct, points_awarded
    )
    VALUES (
      p_attempt_id, v_rec.question_id, v_rec.selected_answer, v_rec.text_answer, v_is_correct, v_awarded
    )
    ON CONFLICT (attempt_id, question_id) DO UPDATE SET
      is_correct = EXCLUDED.is_correct,
      points_awarded = EXCLUDED.points_awarded,
      updated_at = now();
  END LOOP;

  v_score := CASE
    WHEN v_total_possible > 0 THEN round((v_total_earned / v_total_possible) * 10.00, 2)
    ELSE 0
  END;
  v_passed := (v_score >= v_exam.passing_score);

  UPDATE public.exam_attempts
  SET
    status = 'graded',
    is_graded = true,
    submitted_at = coalesce(submitted_at, now()),
    graded_at = now(),
    score = v_score,
    max_score = 10.00,
    correct_count = v_correct_count,
    total_questions = v_total_questions,
    passed = v_passed
  WHERE id = p_attempt_id
  RETURNING * INTO v_attempt;

  v_study_minutes := greatest(
    1,
    least(300, round(extract(epoch FROM (now() - v_attempt.started_at)) / 60.0)::int)
  );
  PERFORM public.update_study_streak(v_attempt.user_id, v_study_minutes);

  SELECT count(*) INTO v_exam_graded_count
  FROM public.exam_attempts
  WHERE user_id = v_attempt.user_id AND status = 'graded';

  INSERT INTO public.user_badges (user_id, badge_id)
  SELECT v_attempt.user_id, ab.id
  FROM public.achievement_badges ab
  WHERE (ab.criteria_type = 'exams_completed' AND v_exam_graded_count >= ab.criteria_value)
     OR (ab.criteria_type = 'exam_score_gte_9' AND v_score >= 9.00)
     OR (ab.criteria_type = 'exam_passed' AND v_passed = true)
  ON CONFLICT (user_id, badge_id) DO NOTHING;

  RETURN jsonb_build_object(
    'attempt_id', v_attempt.id,
    'status', v_attempt.status,
    'score', v_attempt.score,
    'max_score', v_attempt.max_score,
    'correct_count', v_attempt.correct_count,
    'total_questions', v_attempt.total_questions,
    'passed', v_attempt.passed,
    'graded_at', v_attempt.graded_at,
    'needs_manual_review', v_needs_manual_review
  );
END;
$$;

REVOKE ALL ON FUNCTION public.grade_exam_attempt(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grade_exam_attempt(UUID, UUID) TO service_role;

-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_attempt_review(
  p_attempt_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_attempt public.exam_attempts;
  v_exam public.exams;
  v_can_show_solutions BOOLEAN;
  v_items JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Bạn cần đăng nhập.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy lượt làm bài.' USING ERRCODE = 'P0002';
  END IF;

  IF v_attempt.user_id <> v_uid AND NOT public.is_admin_mfa() THEN
    RAISE EXCEPTION 'Không có quyền xem kết quả lượt làm bài này.' USING ERRCODE = '42501';
  END IF;

  IF NOT (v_attempt.status = 'graded' AND v_attempt.is_graded = true) THEN
    RAISE EXCEPTION 'Bài thi chưa được chấm điểm nên chưa thể xem chi tiết.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_exam FROM public.exams WHERE id = v_attempt.exam_id;

  v_can_show_solutions := (
    v_exam.answer_display_mode <> 'after_close'
    OR (v_exam.close_at IS NOT NULL AND now() >= v_exam.close_at)
    OR public.is_teacher_or_admin()
  );

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'question', jsonb_build_object(
        'id', q.id,
        'question_type', q.question_type,
        'difficulty', q.difficulty,
        'stem', q.stem,
        'options', q.options,
        'media_path', q.media_path,
        'formula_latex', q.formula_latex,
        'case_context', q.case_context,
        'points', coalesce(eq.points, 1.00)
      ),
      'answer', jsonb_build_object(
        'selected_answer', ea.selected_answer,
        'text_answer', ea.text_answer,
        'is_flagged', coalesce(ea.is_flagged, false),
        'is_correct', ea.is_correct,
        'points_awarded', coalesce(ea.points_awarded, 0)
      ),
      'solution', CASE
        WHEN v_can_show_solutions THEN jsonb_build_object(
          'correct_answer', qs.correct_answer,
          'explanation', coalesce(qs.explanation, ''),
          'knowledge_points', coalesce(qs.knowledge_points, '{}'::text[])
        )
        ELSE NULL
      END
    )
    ORDER BY u.ord
  ), '[]'::jsonb)
  INTO v_items
  FROM unnest(v_attempt.question_order) WITH ORDINALITY AS u(qid, ord)
  JOIN public.questions q ON q.id = u.qid
  LEFT JOIN public.exam_questions eq ON eq.exam_id = v_attempt.exam_id AND eq.question_id = q.id
  LEFT JOIN public.exam_answers ea ON ea.attempt_id = p_attempt_id AND ea.question_id = q.id
  LEFT JOIN public.question_solutions qs ON qs.question_id = q.id;

  RETURN jsonb_build_object(
    'attempt', to_jsonb(v_attempt),
    'exam', jsonb_build_object(
      'id', v_exam.id,
      'subject_id', v_exam.subject_id,
      'exam_area', v_exam.exam_area,
      'title', v_exam.title,
      'passing_score', v_exam.passing_score,
      'shuffle_options', v_exam.shuffle_options,
      'answer_display_mode', v_exam.answer_display_mode,
      'close_at', v_exam.close_at
    ),
    'solutions_locked', NOT v_can_show_solutions,
    'items', v_items
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_attempt_review(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_attempt_review(UUID) TO authenticated;

-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_question_study_solution(
  p_question_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_q public.questions;
  v_sol public.question_solutions;
  v_has_active_exam BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Bạn cần đăng nhập.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_q FROM public.questions WHERE id = p_question_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy câu hỏi.' USING ERRCODE = 'P0002';
  END IF;

  IF v_q.status <> 'approved' AND NOT public.is_teacher_or_admin() THEN
    RAISE EXCEPTION 'Không có quyền xem đáp án câu hỏi này.' USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.exam_attempts ea
    JOIN public.exams e ON e.id = ea.exam_id
    WHERE ea.user_id = v_uid
      AND ea.status = 'in_progress'
      AND ea.mode = 'exam'
      AND (p_question_id = ANY(ea.question_order) OR e.subject_id = v_q.subject_id)
  ) INTO v_has_active_exam;

  IF v_has_active_exam THEN
    RAISE EXCEPTION 'Không thể xem đáp án ngân hàng câu hỏi khi bạn đang trong một bài thi chính thức.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_sol FROM public.question_solutions WHERE question_id = p_question_id;

  RETURN jsonb_build_object(
    'question_id', p_question_id,
    'correct_answer', v_sol.correct_answer,
    'explanation', coalesce(v_sol.explanation, ''),
    'knowledge_points', coalesce(v_sol.knowledge_points, '{}'::text[])
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_question_study_solution(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_question_study_solution(UUID) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Global Search, Rate Limiting & Audit Event RPCs
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.global_search(
  p_query TEXT,
  p_limit INT DEFAULT 20
)
RETURNS TABLE (
  entity_type TEXT,
  entity_id UUID,
  title TEXT,
  subtitle TEXT,
  path TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_clean TEXT := trim(coalesce(p_query, ''));
  v_pattern TEXT;
  v_limit INT := greatest(1, least(coalesce(p_limit, 20), 50));
BEGIN
  IF v_uid IS NULL OR v_clean = '' THEN
    RETURN;
  END IF;

  v_clean := replace(replace(replace(v_clean, '\', '\\'), '%', '\%'), '_', '\_');
  v_pattern := '%' || v_clean || '%';

  RETURN QUERY
  (
    SELECT
      'subject'::text AS entity_type,
      s.id AS entity_id,
      s.name AS title,
      s.code || ' • ' || s.category AS subtitle,
      '/subjects/' || s.id::text AS path
    FROM public.subjects s
    WHERE s.is_active = true
      AND (s.name ILIKE v_pattern ESCAPE '\' OR s.code ILIKE v_pattern ESCAPE '\')
    LIMIT v_limit
  )
  UNION ALL
  (
    SELECT
      'chapter'::text,
      c.id,
      'Chương ' || c.chapter_number::text || ': ' || c.title,
      s.name,
      '/subjects/' || c.subject_id::text || '?chapter=' || c.id::text
    FROM public.chapters c
    JOIN public.subjects s ON s.id = c.subject_id
    WHERE c.title ILIKE v_pattern ESCAPE '\'
       OR coalesce(c.summary, '') ILIKE v_pattern ESCAPE '\'
    LIMIT v_limit
  )
  UNION ALL
  (
    SELECT
      'question'::text,
      q.id,
      left(q.stem, 120),
      s.code || ' • ' || q.question_type,
      '/questions?highlight=' || q.id::text
    FROM public.questions q
    JOIN public.subjects s ON s.id = q.subject_id
    WHERE q.status = 'approved'
      AND q.stem ILIKE v_pattern ESCAPE '\'
    LIMIT v_limit
  )
  UNION ALL
  (
    SELECT
      'document'::text,
      d.id,
      d.title,
      s.code || ' • ' || upper(d.file_ext),
      '/documents?doc=' || d.id::text
    FROM public.study_documents d
    JOIN public.subjects s ON s.id = d.subject_id
    WHERE (d.is_public = true OR d.uploaded_by = v_uid OR public.is_teacher_or_admin())
      AND (d.title ILIKE v_pattern ESCAPE '\' OR coalesce(d.description, '') ILIKE v_pattern ESCAPE '\')
    LIMIT v_limit
  )
  UNION ALL
  (
    SELECT
      'exam'::text,
      e.id,
      e.title,
      s.code || ' • ' || upper(e.exam_area),
      '/exams?exam=' || e.id::text
    FROM public.exams e
    JOIN public.subjects s ON s.id = e.subject_id
    WHERE e.is_published = true
      AND e.title ILIKE v_pattern ESCAPE '\'
    LIMIT v_limit
  )
  UNION ALL
  (
    SELECT
      'note'::text,
      n.id,
      n.title,
      'Sổ tay cá nhân',
      '/notes?note=' || n.id::text
    FROM public.personal_notes n
    WHERE n.user_id = v_uid
      AND (n.title ILIKE v_pattern ESCAPE '\' OR n.content_markdown ILIKE v_pattern ESCAPE '\')
    LIMIT v_limit
  )
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.global_search(TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.global_search(TEXT, INT) TO authenticated;

-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_rate_key TEXT,
  p_max_requests INT,
  p_window_seconds INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := now();
  v_window INTERVAL := make_interval(secs => greatest(1, p_window_seconds));
  v_row public.edge_rate_limits;
  v_allowed BOOLEAN;
  v_reset_at TIMESTAMPTZ;
BEGIN
  IF current_setting('role', true) <> 'service_role'
     AND current_user NOT IN ('postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'Unauthorized rate limit access' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.edge_rate_limits (rate_key, window_start, request_count)
  VALUES (p_rate_key, v_now, 1)
  ON CONFLICT (rate_key) DO UPDATE SET
    window_start = CASE
      WHEN public.edge_rate_limits.window_start + v_window <= v_now THEN v_now
      ELSE public.edge_rate_limits.window_start
    END,
    request_count = CASE
      WHEN public.edge_rate_limits.window_start + v_window <= v_now THEN 1
      ELSE public.edge_rate_limits.request_count + 1
    END
  RETURNING * INTO v_row;

  v_allowed := (v_row.request_count <= p_max_requests);
  v_reset_at := v_row.window_start + v_window;

  RETURN jsonb_build_object(
    'allowed', v_allowed,
    'current_count', v_row.request_count,
    'remaining', greatest(0, p_max_requests - v_row.request_count),
    'reset_at', v_reset_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(TEXT, INT, INT) TO service_role;

-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.log_audit_event(
  p_actor_id UUID,
  p_actor_role TEXT,
  p_action TEXT,
  p_entity_type TEXT,
  p_entity_id TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_target_table TEXT DEFAULT NULL,
  p_before_state JSONB DEFAULT NULL,
  p_after_state JSONB DEFAULT NULL,
  p_ip_hash TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID;
BEGIN
  IF NOT (
    current_setting('role', true) = 'service_role'
    OR current_user IN ('postgres', 'supabase_admin')
    OR public.is_admin_mfa()
  ) THEN
    RAISE EXCEPTION 'Không có quyền ghi nhật ký kiểm toán.' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_actor_id FROM public.profiles WHERE id = coalesce(p_actor_id, (SELECT auth.uid()));

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata, ip_hash
  )
  VALUES (
    v_actor_id,
    coalesce(p_actor_role, public.current_user_role()),
    p_action,
    p_entity_type,
    p_entity_id,
    coalesce(p_metadata, '{}'::jsonb),
    p_ip_hash
  );

  IF p_target_table IS NOT NULL OR p_before_state IS NOT NULL OR p_after_state IS NOT NULL THEN
    INSERT INTO public.admin_activity_logs (
      admin_id, action, target_table, target_id, before_state, after_state
    )
    VALUES (
      v_actor_id,
      p_action,
      p_target_table,
      p_entity_id,
      p_before_state,
      p_after_state
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.log_audit_event(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, JSONB, JSONB, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_audit_event(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, JSONB, JSONB, TEXT) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 5. Attach Audit Triggers to Critical Tables
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_audit_subjects ON public.subjects;
CREATE TRIGGER trg_audit_subjects
  AFTER INSERT OR UPDATE OR DELETE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

DROP TRIGGER IF EXISTS trg_audit_chapters ON public.chapters;
CREATE TRIGGER trg_audit_chapters
  AFTER INSERT OR UPDATE OR DELETE ON public.chapters
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

DROP TRIGGER IF EXISTS trg_audit_exams ON public.exams;
CREATE TRIGGER trg_audit_exams
  AFTER INSERT OR UPDATE OR DELETE ON public.exams
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

DROP TRIGGER IF EXISTS trg_audit_questions ON public.questions;
CREATE TRIGGER trg_audit_questions
  AFTER INSERT OR UPDATE OR DELETE ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

DROP TRIGGER IF EXISTS trg_audit_music_tracks ON public.music_tracks;
CREATE TRIGGER trg_audit_music_tracks
  AFTER INSERT OR UPDATE OR DELETE ON public.music_tracks
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

DROP TRIGGER IF EXISTS trg_audit_ambient_sounds ON public.ambient_sounds;
CREATE TRIGGER trg_audit_ambient_sounds
  AFTER INSERT OR UPDATE OR DELETE ON public.ambient_sounds
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

DROP TRIGGER IF EXISTS trg_audit_profiles ON public.profiles;
CREATE TRIGGER trg_audit_profiles
  AFTER INSERT OR UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();


-- ----------------------------------------------------------------------------
-- SOURCE: supabase\migrations\0007_table_grants.sql
-- ----------------------------------------------------------------------------
-- ============================================================================
-- ECON STUDY - 0007_table_grants.sql
-- Ensure PostgreSQL table/sequence/schema privileges are granted to
-- Supabase API roles (RLS policies enforce row-level & role-level security).
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Keep internal rate-limit table inaccessible to client roles
REVOKE ALL ON TABLE public.edge_rate_limits FROM anon, authenticated;

-- Ensure future tables/sequences created in public also receive default grants
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON SEQUENCES TO service_role;


-- ----------------------------------------------------------------------------
-- SOURCE: supabase\seed.sql
-- ----------------------------------------------------------------------------
-- ============================================================================
-- ECON STUDY — Rich Vietnamese Seed Data (Idempotent)
-- ============================================================================
-- Includes:
--   1. 17 University Economics / Management / Business / Finance / Marketing subjects
--   2. 8 Comprehensive Chapters for Quản trị học (QTH)
--   3. 26 Approved Questions + 1:1 question_solutions covering all 8 question types
--   4. 4 Configured Sample Exams (TP1, TP2, TP3, Final) for QTH with explicit chapter_ids
--   5. 18 Glossary Terms
--   6. 18 Public Flashcards
--   7. 8 Achievement Badges
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. 17 Subjects (Deterministic UUIDs)
-- ----------------------------------------------------------------------------
INSERT INTO public.subjects (id, code, name, slug, category, credits, description, icon, sort_order, is_active)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'QTH', 'Quản trị học', 'quan-tri-hoc', 'Quản trị', 3, 'Nền tảng về bản chất quản trị, môi trường tổ chức, ra quyết định và 4 chức năng hoạch định, tổ chức, lãnh đạo, kiểm soát.', 'Briefcase', 1, true),
  ('10000000-0000-4000-8000-000000000002', 'KTVM1', 'Kinh tế vi mô', 'kinh-te-vi-mo', 'Kinh tế học', 3, 'Phân tích hành vi người tiêu dùng, doanh nghiệp, cung cầu, độ co giãn và cấu trúc thị trường.', 'TrendingUp', 2, true),
  ('10000000-0000-4000-8000-000000000003', 'KTVM2', 'Kinh tế vĩ mô', 'kinh-te-vi-mo-2', 'Kinh tế học', 3, 'Tổng sản phẩm quốc nội, lạm phát, thất nghiệp, chính sách tài khóa, tiền tệ và mô hình IS-LM/AD-AS.', 'Globe', 3, true),
  ('10000000-0000-4000-8000-000000000004', 'KTL', 'Kinh tế lượng', 'kinh-te-luong', 'Định lượng', 3, 'Mô hình hồi quy tuyến tính OLS, kiểm định giả thuyết, đa cộng tuyến, phương sai sai số thay đổi và tự tương quan.', 'LineChart', 4, true),
  ('10000000-0000-4000-8000-000000000005', 'NLKT', 'Nguyên lý kế toán', 'nguyen-ly-ke-toan', 'Kế toán', 3, 'Đối tượng kế toán, phương trình kế toán cơ bản, hệ thống tài khoản, định khoản và báo cáo tài chính.', 'Calculator', 5, true),
  ('10000000-0000-4000-8000-000000000006', 'KTTC', 'Kế toán tài chính', 'ke-toan-tai-chinh', 'Kế toán', 4, 'Hạch toán tiền, hàng tồn kho, tài sản cố định, công nợ, doanh thu, chi phí và lập BCTC theo chuẩn mực.', 'FileSpreadsheet', 6, true),
  ('10000000-0000-4000-8000-000000000007', 'TCDN', 'Tài chính doanh nghiệp', 'tai-chinh-doanh-nghiep', 'Tài chính', 3, 'Giá trị thời gian của tiền, định giá chứng khoán, chi phí sử dụng vốn WACC, thẩm định dự án NPV/IRR.', 'Landmark', 7, true),
  ('10000000-0000-4000-8000-000000000008', 'TTTC', 'Thị trường tài chính & Các định chế tài chính', 'thi-truong-tai-chinh', 'Tài chính', 3, 'Cấu trúc thị trường tiền tệ, thị trường vốn, ngân hàng thương mại, bảo hiểm và ngân hàng trung ương.', 'Building2', 8, true),
  ('10000000-0000-4000-8000-000000000009', 'QTNL', 'Quản trị nguồn nhân lực', 'quan-tri-nguon-nhan-luc', 'Quản trị', 3, 'Hoạch định nhân lực, tuyển dụng, đào tạo phát triển, đánh giá KPI và hệ thống đãi ngộ.', 'Users', 9, true),
  ('10000000-0000-4000-8000-000000000010', 'MKT', 'Marketing căn bản', 'marketing-can-ban', 'Marketing', 3, 'Hành vi khách hàng, phân khúc thị trường STP, nghiên cứu marketing và phối thức 4P/7P.', 'Megaphone', 10, true),
  ('10000000-0000-4000-8000-000000000011', 'QTCL', 'Quản trị chiến lược', 'quan-tri-chien-luoc', 'Quản trị', 3, 'Phân tích PESTEL, 5 áp lực cạnh tranh Porter, SWOT, lợi thế cạnh tranh và thực thi chiến lược.', 'Compass', 11, true),
  ('10000000-0000-4000-8000-000000000012', 'QTVH', 'Quản trị vận hành & Chuỗi cung ứng', 'quan-tri-van-hanh', 'Vận hành', 3, 'Thiết kế quy trình, hoạch định công suất, EOQ, MRP, Lean/Six Sigma và quản trị logistics.', 'Truck', 12, true),
  ('10000000-0000-4000-8000-000000000013', 'KDQT', 'Kinh doanh quốc tế', 'kinh-doanh-quoc-te', 'Kinh doanh', 3, 'Toàn cầu hóa, lý thuyết thương mại, tỷ giá hối đoái, phương thức thâm nhập thị trường quốc tế.', 'Plane', 13, true),
  ('10000000-0000-4000-8000-000000000014', 'PLKD', 'Pháp luật đại cương & Luật Kinh doanh', 'phap-luat-kinh-doanh', 'Pháp luật', 3, 'Nhà nước và pháp luật, loại hình doanh nghiệp, hợp đồng thương mại và giải quyết tranh chấp.', 'Scale', 14, true),
  ('10000000-0000-4000-8000-000000000015', 'XSTK', 'Xác suất thống kê trong Kinh tế', 'xac-suat-thong-ke', 'Định lượng', 3, 'Biến ngẫu nhiên, phân phối xác suất, ước lượng khoảng tin cậy và kiểm định giả thuyết thống kê.', 'BarChart3', 15, true),
  ('10000000-0000-4000-8000-000000000016', 'QTTC', 'Quản trị tài chính', 'quan-tri-tai-chinh', 'Tài chính', 3, 'Phân tích tỷ số tài chính, quản trị vốn lưu động, đòn bẩy kinh doanh/tài chính và chính sách cổ tức.', 'Wallet', 16, true),
  ('10000000-0000-4000-8000-000000000017', 'KSDN', 'Khởi sự doanh nghiệp & Đổi mới sáng tạo', 'khoi-su-doanh-nghiep', 'Kinh doanh', 2, 'Tư duy thiết kế, Business Model Canvas, Lean Startup, định giá startup và gọi vốn.', 'Rocket', 17, true)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. 8 Chapters for Quản trị học (QTH)
-- ----------------------------------------------------------------------------
INSERT INTO public.chapters (
  id, subject_id, chapter_number, title, summary, theory_markdown,
  key_points, concepts, formulas, examples, review_questions, exercises, sort_order
)
VALUES
  (
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    1,
    'Tổng quan về Quản trị học và Nhà quản trị',
    'Giới thiệu khái niệm quản trị, hiệu suất và hiệu quả, các chức năng cơ bản, cấp bậc và vai trò của nhà quản trị.',
    E'## 1. Khái niệm và bản chất của Quản trị\n\n**Quản trị** là quá trình hoạch định, tổ chức, lãnh đạo và kiểm soát các nguồn lực (nhân lực, tài chính, vật lực, thông tin) của tổ chức nhằm đạt được mục tiêu đã định một cách **có hiệu suất** và **có hiệu quả**.\n\n- **Hiệu suất (Efficiency)**: Làm đúng cách (*doing things right*) — tối thiểu hóa đầu vào trên một đơn vị đầu ra.\n- **Hiệu quả (Effectiveness)**: Làm đúng việc (*doing the right things*) — mức độ đạt được mục tiêu đề ra.\n\n## 2. Cấp bậc và kỹ năng nhà quản trị (Robert Katz)\n\n| Cấp bậc | Kỹ năng kỹ thuật | Kỹ năng nhân sự | Kỹ năng tư duy |\n| :--- | :--- | :--- | :--- |\n| Quản trị cấp cơ sở | Cao | Cao | Thấp |\n| Quản trị cấp trung | Trung bình | Cao | Trung bình |\n| Quản trị cấp cao | Thấp | Cao | Rất cao |\n\n## 3. 10 vai trò của nhà quản trị (Henry Mintzberg)\n\n1. **Nhóm vai trò tương tác (Interpersonal)**: Đại diện, Lãnh đạo, Liên lạc.\n2. **Nhóm vai trò thông tin (Informational)**: Thu thập, Truyền đạt, Phát ngôn.\n3. **Nhóm vai trò quyết định (Decisional)**: Doanh nhân, Giải quyết xáo trộn, Phân bổ nguồn lực, Đàm phán.',
    '["Phân biệt rõ Hiệu suất (Efficiency) và Hiệu quả (Effectiveness).", "4 chức năng quản trị kinh điển: Hoạch định - Tổ chức - Lãnh đạo - Kiểm soát.", "3 nhóm kỹ năng của Robert Katz và tỷ trọng thay đổi theo cấp bậc.", "10 vai trò nhà quản trị của Henry Mintzberg chia thành 3 nhóm."]'::jsonb,
    '[{"term":"Quản trị (Management)","definition":"Quá trình làm việc cùng và thông qua người khác để đạt mục tiêu tổ chức một cách hiệu suất và hiệu quả."},{"term":"Hiệu suất (Efficiency)","definition":"Tỷ lệ giữa kết quả đầu ra và chi phí nguồn lực đầu vào."},{"term":"Hiệu quả (Effectiveness)","definition":"Mức độ hoàn thành các mục tiêu đã đề ra của tổ chức."}]'::jsonb,
    '[{"name":"Chỉ số Hiệu suất (Productivity)","latex":"\\text{Hiệu suất} = \\frac{\\text{Đầu ra (Output)}}{\\text{Đầu vào (Input)}}","description":"Đánh giá mức độ tiết kiệm nguồn lực khi thực hiện công việc."}]'::jsonb,
    '[{"title":"Ví dụ tại doanh nghiệp sản xuất","content":"Một xưởng may cải tiến chuyền giúp giảm 15% lượng vải hao hụt (tăng hiệu suất), nhưng lại may sai mẫu thị trường không tiêu thụ được (giảm hiệu quả). Nhà quản trị giỏi phải cân bằng cả hai."}]'::jsonb,
    '["Tại sao kỹ năng nhân sự lại quan trọng ngang nhau ở cả 3 cấp bậc quản trị?", "Phân tích sự khác biệt giữa vai trò Người đại diện và Người phát ngôn theo Mintzberg."]'::jsonb,
    '[{"question":"Liệt kê 3 tình huống thực tế minh họa cho nhóm vai trò quyết định của Giám đốc chi nhánh ngân hàng.","hint":"Gắn với vai trò doanh nhân, giải quyết xáo trộn và phân bổ nguồn lực."}]'::jsonb,
    1
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    2,
    'Sự phát triển của các tư tưởng Quản trị',
    'Hệ thống hóa các trường phái quản trị cổ điển, tâm lý xã hội, định lượng, hệ thống và ngẫu nhiên.',
    E'## 1. Trường phái Quản trị Cổ điển\n\n- **Quản trị khoa học (Frederick W. Taylor)**: Chuẩn hóa thao tác, nghiên cứu thời gian và chuyển động, trả lương theo sản phẩm.\n- **Quản trị hành chính (Henri Fayol)**: Đề xuất 14 nguyên tắc quản trị (phân công lao động, thống nhất mệnh lệnh, quyền hạn đi đôi với trách nhiệm...).\n- **Tổ chức quan liêu (Max Weber)**: Phân cấp rõ ràng, quy tắc thành văn, tuyển dụng theo năng lực.\n\n## 2. Trường phái Tâm lý - Xã hội (Hành vi)\n\n- **Thí nghiệm Hawthorne (Elton Mayo)**: Năng suất lao động chịu ảnh hưởng lớn bởi sự quan tâm của cấp trên, quan hệ nhóm phi chính thức và tinh thần làm việc.\n- **Thuyết X & Thuyết Y (Douglas McGregor)**: Thuyết X giả định con người lười biếng, cần kiểm soát chặt; Thuyết Y tin con người chủ động, sáng tạo khi được trao quyền.\n\n## 3. Tiếp cận Hiện đại\n\n- **Quản trị định lượng**: Ứng dụng toán học, thống kê, tối ưu hóa và mô phỏng vào ra quyết định.\n- **Tiếp cận Hệ thống & Ngẫu nhiên (Contingency)**: Không có một mô hình quản trị duy nhất đúng cho mọi tình huống.',
    '["Frederick Taylor là cha đẻ của Quản trị khoa học.", "Henri Fayol nổi tiếng với 14 nguyên tắc quản trị hành chính.", "Thí nghiệm Hawthorne mở đầu cho trường phái Tâm lý - Xã hội.", "Thuyết ngẫu nhiên khẳng định cách quản trị phụ thuộc vào bối cảnh cụ thể."]'::jsonb,
    '[{"term":"Thống nhất mệnh lệnh","definition":"Mỗi nhân viên chỉ nên nhận mệnh lệnh trực tiếp từ một cấp trên duy nhất (Fayol)."},{"term":"Hiệu ứng Hawthorne","definition":"Hiện tượng người lao động thay đổi hành vi và năng suất khi biết mình đang được quan sát và quan tâm."}]'::jsonb,
    '[]'::jsonb,
    '[{"title":"Ứng dụng Thuyết X và Y trong thực tiễn","content":"Trong dây chuyền sản xuất đòi hỏi kỷ luật an toàn nghiêm ngặt, nhà quản trị thường áp dụng kiểm soát chặt (gần Thuyết X), còn trong đội ngũ R&D công nghệ thì áp dụng trao quyền và tự chủ (Thuyết Y)."}]'::jsonb,
    '["So sánh điểm giống và khác nhau giữa Taylor và Fayol.", "Tại sao tiếp cận hệ thống xem doanh nghiệp là một hệ thống mở?"]'::jsonb,
    '[{"question":"Phân tích 3 nguyên tắc trong 14 nguyên tắc của Henri Fayol còn giữ nguyên giá trị trong doanh nghiệp hiện đại.","hint":"Tham khảo nguyên tắc phân công lao động, thống nhất chỉ huy và công bằng."}]'::jsonb,
    2
  ),
  (
    '20000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    3,
    'Môi trường tổ chức và Văn hóa doanh nghiệp',
    'Phân tích môi trường vĩ mô (PESTEL), môi trường vi mô (5 áp lực Porter), môi trường nội bộ và văn hóa tổ chức.',
    E'## 1. Phân loại môi trường tổ chức\n\n- **Môi trường vĩ mô (Tổng quát) — PESTEL**: Chính trị (Political), Kinh tế (Economic), Xã hội (Social), Công nghệ (Technological), Môi trường tự nhiên (Environmental), Pháp lý (Legal).\n- **Môi trường vi mô (Ngành) — 5 áp lực của Michael Porter**:\n  1. Đối thủ cạnh tranh hiện tại\n  2. Nguy cơ từ đối thủ tiềm ẩn\n  3. Quyền thương lượng của nhà cung cấp\n  4. Quyền thương lượng của khách hàng\n  5. Đe dọa từ sản phẩm thay thế\n- **Môi trường nội bộ**: Nguồn nhân lực, tài chính, công nghệ, R&D, thương hiệu và văn hóa doanh nghiệp.\n\n## 2. Văn hóa tổ chức (Edgar Schein)\n\nGồm 3 tầng lớp: (1) Cấu trúc hữu hình (logo, đồng phục, nghi lễ), (2) Giá trị được tuyên bố (tầm nhìn, sứ mệnh, giá trị cốt lõi), (3) Các ngầm định nền tảng.',
    '["Mô hình PESTEL phân tích 6 nhóm yếu tố môi trường vĩ mô.", "Mô hình 5 áp lực cạnh tranh của Michael Porter đánh giá sức hấp dẫn của ngành.", "Văn hóa tổ chức gồm 3 cấp độ theo Edgar Schein."]'::jsonb,
    '[{"term":"PESTEL","definition":"Công cụ phân tích 6 yếu tố vĩ mô: Chính trị, Kinh tế, Xã hội, Công nghệ, Môi trường, Pháp lý."},{"term":"Văn hóa doanh nghiệp","definition":"Hệ thống các giá trị, niềm tin, chuẩn mực được chia sẻ và chi phối hành vi thành viên trong tổ chức."}]'::jsonb,
    '[]'::jsonb,
    '[{"title":"Áp dụng 5 áp lực Porter cho ngành bán lẻ cà phê chuỗi","content":"Rào cản gia nhập ngành thấp khiến nguy cơ đối thủ mới cao, sản phẩm thay thế phong phú (trà sữa, nước đóng chai) và quyền lực khách hàng cao nhờ chi phí chuyển đổi gần bằng 0."}]'::jsonb,
    '["Phân biệt môi trường vĩ mô và môi trường vi mô.", "Làm thế nào văn hóa doanh nghiệp mạnh có thể trở thành rào cản khi chuyển đổi số?"]'::jsonb,
    '[{"question":"Thực hiện phân tích ngắn PESTEL cho một doanh nghiệp thương mại điện tử tại Việt Nam.","hint":"Chú ý yếu tố hạ tầng thanh toán số (Công nghệ) và Luật bảo vệ quyền lợi người tiêu dùng (Pháp lý)."}]'::jsonb,
    3
  ),
  (
    '20000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    4,
    'Ra quyết định quản trị',
    'Quy trình ra quyết định hợp lý 8 bước, điều kiện chắc chắn/rủi ro/bất định và các thiên kiến nhận thức.',
    E'## 1. Quy trình ra quyết định hợp lý\n\n1. Xác định vấn đề\n2. Xác định tiêu chí quyết định\n3. Phân bổ trọng số cho các tiêu chí\n4. Phát triển các phương án\n5. Đánh giá các phương án\n6. Lựa chọn phương án tối ưu\n7. Thực thi phương án đã chọn\n8. Đánh giá hiệu quả quyết định\n\n## 2. Điều kiện ra quyết định\n\n- **Chắc chắn (Certainty)**: Biết trước kết quả của từng phương án.\n- **Rủi ro (Risk)**: Ước lượng được xác suất xảy ra của các trạng thái (tính Giá trị kỳ vọng $EMV$).\n- **Bất định (Uncertainty)**: Không biết xác suất; dùng tiêu chuẩn Maximax, Maximin hoặc Minimax Regret.',
    '["Phân biệt quyết định theo chương trình (lặp lại) và không theo chương trình (mới, phức tạp).", "Công thức Giá trị tiền tệ kỳ vọng EMV trong điều kiện rủi ro.", "Mô hình hợp lý giới hạn (Bounded Rationality) của Herbert Simon hướng tới phương án thỏa mãn."]'::jsonb,
    '[{"term":"Hợp lý giới hạn (Bounded Rationality)","definition":"Do giới hạn thông tin và thời gian, nhà quản trị chọn phương án thỏa mãn (satisficing) thay vì tối ưu tuyệt đối."}]'::jsonb,
    '[{"name":"Giá trị kỳ vọng (EMV)","latex":"EMV = \\sum_{i=1}^{n} P_i \\times V_i","description":"P_i là xác suất xảy ra trạng thái i; V_i là kết quả tài chính tương ứng."}]'::jsonb,
    '[{"title":"Tính EMV lựa chọn dự án","content":"Dự án A có 60% cơ hội lãi 500 triệu và 40% cơ hội lỗ 100 triệu => EMV = 0.6*500 + 0.4*(-100) = 260 triệu đồng."}]'::jsonb,
    '["Khi nào nhà quản trị nên dùng phương pháp Động não (Brainstorming) và kỹ thuật Delphi?", "Nêu 3 thiên kiến nhận thức phổ biến khi ra quyết định."]'::jsonb,
    '[{"question":"Một cửa hàng cân nhắc nhập lô hàng: nếu thị trường tốt (xác suất 0.7) lãi 120 triệu, nếu xấu (0.3) lỗ 40 triệu. Tính EMV.","hint":"Áp dụng công thức EMV = 0.7*120 + 0.3*(-40)."}]'::jsonb,
    4
  ),
  (
    '20000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000001',
    5,
    'Chức năng Hoạch định',
    'Vai trò của hoạch định, mục tiêu SMART, quản trị theo mục tiêu MBO, ma trận SWOT và hoạch định chiến lược.',
    E'## 1. Khái niệm và hệ thống mục tiêu\n\n**Hoạch định** là quá trình thiết lập mục tiêu và xác định phương thức tốt nhất để đạt mục tiêu đó.\n\n- Nguyên tắc đặt mục tiêu **SMART**: Specific (Cụ thể), Measurable (Đo lường được), Achievable (Khả thi), Relevant (Phù hợp), Time-bound (Có thời hạn).\n- **MBO (Management by Objectives — Peter Drucker)**: Quản trị theo mục tiêu với sự tham gia thiết lập mục tiêu từ cấp dưới và đánh giá theo kết quả đạt được.\n\n## 2. Công cụ hoạch định chiến lược\n\n- **Ma trận SWOT**: Kết hợp Điểm mạnh (S), Điểm yếu (W) bên trong với Cơ hội (O), Thách thức (T) bên ngoài để hình thành chiến lược SO, WO, ST, WT.\n- **3 chiến lược cạnh tranh tổng quát (Porter)**: Dẫn đầu chi phí, Khác biệt hóa, Tập trung.',
    '["Hoạch định là chức năng nền tảng định hướng cho Tổ chức, Lãnh đạo và Kiểm soát.", "Mục tiêu chuẩn phải thỏa mãn 5 tiêu chí SMART.", "MBO nhấn mạnh sự đồng thuận mục tiêu giữa cấp trên và cấp dưới."]'::jsonb,
    '[{"term":"MBO","definition":"Phương pháp quản trị mà mục tiêu cụ thể được thống nhất chung giữa cấp trên và nhân viên, làm cơ sở đánh giá định kỳ."}]'::jsonb,
    '[]'::jsonb,
    '[{"title":"Chuyển mục tiêu chung thành SMART","content":"Thay vì nói \"Tăng doanh số năm tới\", mục tiêu SMART là: \"Tăng doanh thu kênh online thêm 25% trong Quý 3/2026 so với cùng kỳ năm trước\"."}]'::jsonb,
    '["Phân biệt kế hoạch chiến lược và kế hoạch tác nghiệp.", "Tại sao quá trình hoạch định vẫn có giá trị ngay cả khi môi trường thay đổi nhanh?"]'::jsonb,
    '[{"question":"Xây dựng 1 chiến lược SO và 1 chiến lược WT cho một thương hiệu thời trang Việt muốn mở rộng xuất khẩu.","hint":"SO tận dụng điểm mạnh để nắm bắt cơ hội; WT giảm điểm yếu để né tránh rủi ro."}]'::jsonb,
    5
  ),
  (
    '20000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000001',
    6,
    'Chức năng Tổ chức',
    'Chuyên môn hóa, tầm hạn quản trị, tập quyền và phân quyền, các mô hình cơ cấu tổ chức.',
    E'## 1. Các nguyên tắc thiết kế cơ cấu tổ chức\n\n- **Chuyên môn hóa công việc**: Chia nhỏ nhiệm vụ để tăng thành thạo.\n- **Tầm hạn quản trị (Span of Control)**: Số lượng nhân viên cấp dưới báo cáo trực tiếp cho một nhà quản trị. Tầm hạn rộng tạo cơ cấu phẳng; tầm hạn hẹp tạo cơ cấu cao.\n- **Tập quyền vs Phân quyền & Ủy quyền**: Trao quyền ra quyết định xuống cấp thấp hơn để tăng tính linh hoạt.\n\n## 2. Các mô hình cơ cấu tổ chức phổ biến\n\n1. **Cơ cấu chức năng**: Nhóm theo chuyên môn (Marketing, Tài chính, Nhân sự).\n2. **Cơ cấu theo sản phẩm / khu vực / khách hàng**: Phù hợp doanh nghiệp đa ngành, đa thị trường.\n3. **Cơ cấu ma trận (Matrix)**: Kết hợp chức năng và dự án — nhân viên có 2 cấp trên (vi phạm nhẹ nguyên tắc thống nhất mệnh lệnh nhưng tối ưu nguồn lực chuyên gia).',
    '["Tầm hạn quản trị tỷ lệ nghịch với số tầng nấc trung gian trong tổ chức.", "Ủy quyền hiệu quả phải gắn liền quyền hạn với trách nhiệm tương xứng.", "Cơ cấu ma trận phá vỡ nguyên tắc thống nhất mệnh lệnh nhưng tăng linh hoạt dự án."]'::jsonb,
    '[{"term":"Tầm hạn quản trị (Span of Control)","definition":"Số lượng thuộc cấp trực tiếp mà một nhà quản trị có thể điều hành hữu hiệu."}]'::jsonb,
    '[]'::jsonb,
    '[{"title":"Lựa chọn cơ cấu cho công ty phần mềm","content":"Công ty phát triển đồng thời 4 sản phẩm SaaS thường dùng cơ cấu ma trận: kỹ sư thuộc phòng Kỹ thuật nhưng được phân công vào từng đội sản phẩm cụ thể."}]'::jsonb,
    '["Những yếu tố nào quyết định tầm hạn quản trị rộng hay hẹp?", "Phân biệt phân quyền và ủy quyền."]'::jsonb,
    '[{"question":"So sánh ưu nhược điểm của cơ cấu chức năng và cơ cấu ma trận.","hint":"Xét trên tiêu chí phối hợp liên phòng ban, chi phí quản lý và xung đột quyền lực."}]'::jsonb,
    6
  ),
  (
    '20000000-0000-4000-8000-000000000007',
    '10000000-0000-4000-8000-000000000001',
    7,
    'Chức năng Lãnh đạo và Động viên',
    'Quyền lực lãnh đạo, các phong cách lãnh đạo, thuyết nhu cầu Maslow, Hai nhân tố Herzberg và Kỳ vọng Vroom.',
    E'## 1. Quyền lực và Phong cách lãnh đạo\n\n- **5 nguồn quyền lực (French & Raven)**: Hợp pháp, Khen thưởng, Trừng phạt, Chuyên môn, Tham chiếu (Uy tín).\n- **Phong cách lãnh đạo (Kurt Lewin)**: Độc đoán, Dân chủ, Tự do.\n\n## 2. Các học thuyết động viên\n\n- **Tháp nhu cầu Maslow**: Sinh lý -> An toàn -> Xã hội -> Được tôn trọng -> Tự thể hiện.\n- **Thuyết Hai nhân tố (Herzberg)**:\n  - *Nhân tố duy trì (Hygiene)*: Lương cơ bản, điều kiện làm việc, chính sách (nếu thiếu gây bất mãn, đủ chỉ giúp không bất mãn).\n  - *Nhân tố động viên (Motivators)*: Thành tựu, công nhận, cơ hội thăng tiến (tạo động lực thực sự).\n- **Thuyết Kỳ vọng (Victor Vroom)**: $M = E \\times I \\times V$.',
    '["Phân biệt Quản lý (tập trung hệ thống, ổn định) và Lãnh đạo (tạo tầm nhìn, truyền cảm hứng).", "Tháp Maslow có 5 bậc từ nhu cầu cơ bản đến tự thể hiện.", "Herzberg phân biệt nhân tố duy trì và nhân tố động viên."]'::jsonb,
    '[{"term":"Nhân tố duy trì (Herzberg)","definition":"Các yếu tố môi trường công việc giúp ngăn ngừa sự bất mãn nhưng bản thân chúng không tạo ra động lực cao dài hạn."}]'::jsonb,
    '[{"name":"Động lực theo Thuyết Kỳ vọng Vroom","latex":"M = E \\times I \\times V","description":"E: Kỳ vọng (nỗ lực->kết quả); I: Công cụ (kết quả->phần thưởng); V: Giá trị phần thưởng."}]'::jsonb,
    '[{"title":"Áp dụng thuyết Vroom","content":"Nếu nhân viên tin rằng làm tốt sẽ được thưởng (I cao), nỗ lực sẽ làm tốt (E cao), nhưng phần thưởng là phiếu giảm giá không hấp dẫn họ (V = 0), thì động lực M = 0."}]'::jsonb,
    '["Tại sao lương thưởng cơ bản lại được Herzberg xếp vào nhóm nhân tố duy trì?", "Khi nào phong cách lãnh đạo độc đoán mang lại hiệu quả cao nhất?"]'::jsonb,
    '[{"question":"Đề xuất gói giải pháp tạo động lực phi tài chính cho nhân viên Gen Z dựa trên tháp Maslow và Herzberg.","hint":"Nhấn mạnh sự công nhận, tự chủ công việc và cơ hội học hỏi."}]'::jsonb,
    7
  ),
  (
    '20000000-0000-4000-8000-000000000008',
    '10000000-0000-4000-8000-000000000001',
    8,
    'Chức năng Kiểm soát',
    'Quy trình kiểm soát 4 bước, kiểm soát lường trước/đồng thời/phản hồi, KPI và Thẻ điểm cân bằng (BSC).',
    E'## 1. Quy trình kiểm soát cơ bản\n\n1. Thiết lập các tiêu chuẩn (KPI, định mức, ngân sách)\n2. Đo lường kết quả thực tế\n3. So sánh kết quả thực tế với tiêu chuẩn để phát hiện sai lệch\n4. Thực hiện hành động điều chỉnh (hoặc điều chỉnh tiêu chuẩn nếu bất hợp lý)\n\n## 2. Phân loại kiểm soát theo thời điểm\n\n- **Kiểm soát lường trước (Feedforward)**: Ngăn ngừa sai sót trước khi hoạt động diễn ra (VD: kiểm tra nguyên vật liệu đầu vào, đào tạo nhân viên trước khi đứng quầy).\n- **Kiểm soát đồng thời (Concurrent)**: Giám sát ngay trong quá trình thực hiện.\n- **Kiểm soát phản hồi (Feedback)**: Đánh giá sau khi kết thúc quá trình.\n\n## 3. Thẻ điểm cân bằng (Balanced Scorecard — Kaplan & Norton)\n\nĐo lường hiệu quả tổ chức qua 4 khía cạnh: Tài chính, Khách hàng, Quy trình nội bộ, Học hỏi & Phát triển.',
    '["Kiểm soát khép kín chu trình quản trị và cung cấp đầu vào cho chu trình hoạch định mới.", "Kiểm soát lường trước chủ động phòng ngừa sai lệch trước khi tổn thất xảy ra.", "Thẻ điểm cân bằng BSC kết hợp thước đo tài chính và phi tài chính trên 4 phương diện."]'::jsonb,
    '[{"term":"Kiểm soát lường trước","definition":"Hình thức kiểm soát tập trung vào nguồn lực đầu vào nhằm ngăn ngừa vấn đề phát sinh."}]'::jsonb,
    '[{"name":"Độ lệch kiểm soát","latex":"\\Delta = \\text{Kết quả thực tế} - \\text{Tiêu chuẩn đề ra}","description":"Đánh giá mức sai lệch nằm trong hay ngoài vùng dung sai cho phép."}]'::jsonb,
    '[{"title":"Ví dụ 3 loại kiểm soát tại chuỗi F&B","content":"Kiểm tra hạn sử dụng nguyên liệu lúc nhập kho là lường trước; quản lý ca quan sát thao tác pha chế là đồng thời; khảo sát điểm CSAT cuối tuần là phản hồi."}]'::jsonb,
    '["Tại sao kiểm soát lường trước thường khó thiết kế nhưng tiết kiệm chi phí nhất?", "Nêu 4 khía cạnh của Thẻ điểm cân bằng (BSC)."]'::jsonb,
    '[{"question":"Thiết kế 4 chỉ số KPI đại diện cho 4 khía cạnh BSC của một trung tâm đào tạo kỹ năng mềm.","hint":"Mỗi khía cạnh 1 chỉ số đo lường được rõ ràng."}]'::jsonb,
    8
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. 26 Approved Questions + 1:1 question_solutions (All 8 Question Types)
-- ----------------------------------------------------------------------------
INSERT INTO public.questions (
  id, subject_id, chapter_id, question_type, difficulty, status,
  stem, options, media_path, formula_latex, case_context, tags, content_hash
)
VALUES
  -- QTH Chapter 1 (2 questions)
  (
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'single_choice',
    'easy',
    'approved',
    'Theo Robert Katz, kỹ năng nào giữ tỷ trọng quan trọng nhất đối với nhà quản trị cấp cao?',
    '[{"key":"A","text":"Kỹ năng kỹ thuật (Technical skills)"},{"key":"B","text":"Kỹ năng tư duy / nhận thức (Conceptual skills)"},{"key":"C","text":"Kỹ năng thao tác vận hành máy móc"},{"key":"D","text":"Kỹ năng ghi chép hành chính"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-1', 'katz'],
    'seed-qth-01'
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'multiple_choice',
    'medium',
    'approved',
    'Theo Henry Mintzberg, những vai trò nào sau đây thuộc nhóm vai trò Thông tin (Informational roles) của nhà quản trị?',
    '[{"key":"A","text":"Người thu thập thông tin (Monitor)"},{"key":"B","text":"Người đàm phán (Negotiator)"},{"key":"C","text":"Người truyền đạt thông tin (Disseminator)"},{"key":"D","text":"Người phát ngôn (Spokesperson)"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-1', 'mintzberg'],
    'seed-qth-02'
  ),

  -- QTH Chapter 2 (2 questions)
  (
    '30000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    'true_false',
    'easy',
    'approved',
    'Nguyên tắc "Thống nhất mệnh lệnh" của Henri Fayol quy định mỗi nhân viên chỉ nhận lệnh từ một cấp trên trực tiếp duy nhất.',
    '[{"key":"true","text":"Đúng"},{"key":"false","text":"Sai"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-2', 'fayol'],
    'seed-qth-03'
  ),
  (
    '30000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    'fill_blank',
    'medium',
    'approved',
    'Thí nghiệm nổi tiếng tại nhà máy Hawthorne do Elton Mayo chủ trì đã đặt nền móng cho trường phái quản trị ________.',
    '[]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-2', 'hawthorne'],
    'seed-qth-04'
  ),

  -- QTH Chapter 3 (2 questions)
  (
    '30000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000003',
    'single_choice',
    'easy',
    'approved',
    'Yếu tố nào sau đây KHÔNG nằm trong mô hình 5 áp lực cạnh tranh của Michael Porter?',
    '[{"key":"A","text":"Quyền thương lượng của nhà cung cấp"},{"key":"B","text":"Đe dọa từ sản phẩm thay thế"},{"key":"C","text":"Tỷ lệ lạm phát của nền kinh tế"},{"key":"D","text":"Nguy cơ từ đối thủ tiềm ẩn"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-3', 'porter'],
    'seed-qth-05'
  ),
  (
    '30000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000003',
    'case_study',
    'hard',
    'approved',
    'Dựa vào tình huống trên, áp lực cạnh tranh nào đang tác động trực tiếp và mạnh nhất lên chuỗi trà sữa ABC?',
    '[{"key":"A","text":"Quyền thương lượng của nhà cung cấp bao bì"},{"key":"B","text":"Sự cạnh tranh gay gắt của đối thủ hiện tại kết hợp rào cản gia nhập thấp"},{"key":"C","text":"Chính sách thuế nhập khẩu nông sản"},{"key":"D","text":"Sự thiếu hụt lao động trình độ tiến sĩ"}]'::jsonb,
    NULL, NULL,
    'Chuỗi trà sữa ABC hoạt động tại khu vực gần các trường đại học. Trong vòng 6 tháng qua, có thêm 8 thương hiệu đồ uống mới mở cửa trên cùng tuyến phố với chi phí đầu tư mặt bằng ban đầu không lớn, liên tục tung khuyến mãi mua 1 tặng 1 khiến biên lợi nhuận của ABC giảm 20%.',
    ARRAY['QTH', 'chuong-3', 'case-study'],
    'seed-qth-06'
  ),

  -- QTH Chapter 4 (2 questions)
  (
    '30000000-0000-4000-8000-000000000007',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000004',
    'formula_based',
    'medium',
    'approved',
    'Một doanh nghiệp cân nhắc mở rộng cửa hàng mới. Nếu nhu cầu thị trường cao (xác suất 0.6), lợi nhuận kỳ vọng đạt 400 triệu đồng; nếu nhu cầu thấp (xác suất 0.4), lỗ 100 triệu đồng. Hãy tính Giá trị tiền tệ kỳ vọng EMV (đơn vị: triệu đồng).',
    '[]'::jsonb,
    NULL,
    'EMV = \sum P_i \times V_i',
    NULL,
    ARRAY['QTH', 'chuong-4', 'emv'],
    'seed-qth-07'
  ),
  (
    '30000000-0000-4000-8000-000000000008',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000004',
    'single_choice',
    'medium',
    'approved',
    'Theo mô hình hợp lý giới hạn (Bounded Rationality) của Herbert Simon, nhà quản trị thường lựa chọn phương án nào?',
    '[{"key":"A","text":"Phương án tối ưu tuyệt đối với thông tin hoàn hảo"},{"key":"B","text":"Phương án thỏa mãn (Satisficing) đủ tốt trong giới hạn thời gian và thông tin"},{"key":"C","text":"Phương án ngẫu nhiên không cần tiêu chí"},{"key":"D","text":"Phương án chi phí bằng 0"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-4', 'simon'],
    'seed-qth-08'
  ),

  -- QTH Chapter 5 (2 questions)
  (
    '30000000-0000-4000-8000-000000000009',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000005',
    'multiple_choice',
    'easy',
    'approved',
    'Trong mô hình thiết lập mục tiêu SMART, các chữ cái S và M đại diện cho những tiêu chí nào?',
    '[{"key":"A","text":"Specific (Cụ thể)"},{"key":"B","text":"Measurable (Đo lường được)"},{"key":"C","text":"Maximum (Tối đa hóa)"},{"key":"D","text":"Secret (Bảo mật)"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-5', 'smart'],
    'seed-qth-09'
  ),
  (
    '30000000-0000-4000-8000-000000000010',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000005',
    'essay',
    'medium',
    'approved',
    'Trình bày bản chất của phương pháp Quản trị theo mục tiêu (MBO) và nêu ít nhất 3 lợi ích của MBO đối với doanh nghiệp.',
    '[]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-5', 'mbo'],
    'seed-qth-10'
  ),

  -- QTH Chapter 6 (2 questions)
  (
    '30000000-0000-4000-8000-000000000011',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000006',
    'single_choice',
    'medium',
    'approved',
    'Mô hình cơ cấu tổ chức nào cho phép nhân viên thuộc một phòng ban chức năng đồng thời tham gia báo cáo cho trưởng dự án?',
    '[{"key":"A","text":"Cơ cấu trực tuyến đơn giản"},{"key":"B","text":"Cơ cấu ma trận (Matrix)"},{"key":"C","text":"Cơ cấu theo địa lý thuần túy"},{"key":"D","text":"Cơ cấu tập quyền tuyệt đối"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-6', 'matrix'],
    'seed-qth-11'
  ),
  (
    '30000000-0000-4000-8000-000000000012',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000006',
    'true_false',
    'easy',
    'approved',
    'Với cùng quy mô nhân sự, tầm hạn quản trị rộng sẽ dẫn đến cơ cấu tổ chức có ít tầng nấc trung gian (cơ cấu phẳng) hơn.',
    '[{"key":"true","text":"Đúng"},{"key":"false","text":"Sai"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-6', 'span-of-control'],
    'seed-qth-12'
  ),

  -- QTH Chapter 7 (2 questions)
  (
    '30000000-0000-4000-8000-000000000013',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000007',
    'single_choice',
    'medium',
    'approved',
    'Theo thuyết Hai nhân tố của Frederick Herzberg, yếu tố nào sau đây thuộc nhóm "Nhân tố động viên" (Motivators)?',
    '[{"key":"A","text":"Chính sách và quy định công ty"},{"key":"B","text":"Điều kiện làm việc an toàn"},{"key":"C","text":"Sự công nhận thành tích và cơ hội thăng tiến"},{"key":"D","text":"Mối quan hệ bình thường với đồng nghiệp"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-7', 'herzberg'],
    'seed-qth-13'
  ),
  (
    '30000000-0000-4000-8000-000000000014',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000007',
    'image_based',
    'easy',
    'approved',
    'Quan sát sơ đồ Tháp nhu cầu Maslow (từ đáy lên đỉnh 5 bậc): Bậc cao nhất ở đỉnh tháp (số 5) thể hiện nhu cầu nào?',
    '[{"key":"A","text":"Nhu cầu sinh lý"},{"key":"B","text":"Nhu cầu an toàn"},{"key":"C","text":"Nhu cầu xã hội"},{"key":"D","text":"Nhu cầu tự thể hiện bản thân (Self-actualization)"}]'::jsonb,
    'questions/maslow-pyramid.png', NULL, NULL,
    ARRAY['QTH', 'chuong-7', 'maslow', 'image'],
    'seed-qth-14'
  ),

  -- QTH Chapter 8 (2 questions)
  (
    '30000000-0000-4000-8000-000000000015',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000008',
    'single_choice',
    'easy',
    'approved',
    'Việc bộ phận QC kiểm tra chất lượng nguyên liệu đầu vào trước khi đưa vào dây chuyền sản xuất là hình thức kiểm soát nào?',
    '[{"key":"A","text":"Kiểm soát lường trước (Feedforward control)"},{"key":"B","text":"Kiểm soát phản hồi (Feedback control)"},{"key":"C","text":"Kiểm soát sau bán hàng"},{"key":"D","text":"Kiểm soát tài chính cuối kỳ"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-8', 'control'],
    'seed-qth-15'
  ),
  (
    '30000000-0000-4000-8000-000000000016',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000008',
    'multiple_choice',
    'medium',
    'approved',
    'Thẻ điểm cân bằng (Balanced Scorecard) của Kaplan & Norton bao gồm những khía cạnh nào?',
    '[{"key":"A","text":"Tài chính"},{"key":"B","text":"Khách hàng"},{"key":"C","text":"Quy trình nội bộ"},{"key":"D","text":"Học hỏi và phát triển"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['QTH', 'chuong-8', 'bsc'],
    'seed-qth-16'
  ),

  -- Core Subjects Questions (10 questions across KTVM1, KTVM2, KTL, NLKT, TCDN, MKT, XSTK, QTCL)
  (
    '30000000-0000-4000-8000-000000000017',
    '10000000-0000-4000-8000-000000000002',
    NULL,
    'formula_based',
    'medium',
    'approved',
    'Khi giá hàng hóa X tăng 10% làm lượng cầu giảm 20%, hãy tính hệ số co giãn của cầu theo giá Ed (nhập số thực, ví dụ -2).',
    '[]'::jsonb,
    NULL,
    'E_d = \frac{\%\Delta Q_d}{\%\Delta P}',
    NULL,
    ARRAY['KTVM1', 'co-gian'],
    'seed-ktvm1-01'
  ),
  (
    '30000000-0000-4000-8000-000000000018',
    '10000000-0000-4000-8000-000000000002',
    NULL,
    'single_choice',
    'easy',
    'approved',
    'Trong thị trường cạnh tranh hoàn hảo, doanh nghiệp tối đa hóa lợi nhuận tại mức sản lượng có:',
    '[{"key":"A","text":"P = MC (Giá bằng Chi phí biên)"},{"key":"B","text":"P > ATC tối thiểu"},{"key":"C","text":"MR > MC"},{"key":"D","text":"FC = VC"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['KTVM1', 'canh-tranh-hoan-hao'],
    'seed-ktvm1-02'
  ),
  (
    '30000000-0000-4000-8000-000000000019',
    '10000000-0000-4000-8000-000000000003',
    NULL,
    'formula_based',
    'medium',
    'approved',
    'Trong nền kinh tế đóng có khuynh hướng tiêu dùng biên MPC = 0.75 và không có thuế thu nhập biên, số nhân chi tiêu tự định k bằng bao nhiêu?',
    '[]'::jsonb,
    NULL,
    'k = \frac{1}{1 - MPC}',
    NULL,
    ARRAY['KTVM2', 'so-nhan'],
    'seed-ktvm2-01'
  ),
  (
    '30000000-0000-4000-8000-000000000020',
    '10000000-0000-4000-8000-000000000003',
    NULL,
    'single_choice',
    'medium',
    'approved',
    'Công cụ nào sau đây thuộc chính sách tài khóa mở rộng của Chính phủ?',
    '[{"key":"A","text":"Tăng lãi suất tái chiết khấu"},{"key":"B","text":"Tăng chi tiêu công và giảm thuế"},{"key":"C","text":"Tăng tỷ lệ dự trữ bắt buộc"},{"key":"D","text":"Bán trái phiếu chính phủ trên thị trường mở"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['KTVM2', 'tai-khoa'],
    'seed-ktvm2-02'
  ),
  (
    '30000000-0000-4000-8000-000000000021',
    '10000000-0000-4000-8000-000000000004',
    NULL,
    'single_choice',
    'medium',
    'approved',
    'Trong mô hình hồi quy tuyến tính OLS, hiện tượng các biến độc lập có mối tương quan tuyến tính chặt chẽ với nhau được gọi là:',
    '[{"key":"A","text":"Phương sai sai số thay đổi (Heteroskedasticity)"},{"key":"B","text":"Đa cộng tuyến (Multicollinearity)"},{"key":"C","text":"Tự tương quan (Autocorrelation)"},{"key":"D","text":"Phân phối chuẩn phần dư"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['KTL', 'ols'],
    'seed-ktl-01'
  ),
  (
    '30000000-0000-4000-8000-000000000022',
    '10000000-0000-4000-8000-000000000005',
    NULL,
    'fill_blank',
    'easy',
    'approved',
    'Phương trình kế toán cơ bản thể hiện cân đối giữa Tài sản và Nguồn vốn là: Tài sản = Nợ phải trả + ________.',
    '[]'::jsonb,
    NULL,
    '\text{Tài sản} = \text{Nợ phải trả} + \text{Vốn chủ sở hữu}',
    NULL,
    ARRAY['NLKT', 'phuong-trinh-ke-toan'],
    'seed-nlkt-01'
  ),
  (
    '30000000-0000-4000-8000-000000000023',
    '10000000-0000-4000-8000-000000000007',
    NULL,
    'formula_based',
    'medium',
    'approved',
    'Doanh nghiệp có Lợi nhuận sau thuế 300 tỷ đồng và Vốn chủ sở hữu bình quân 1500 tỷ đồng. Tính tỷ suất sinh lời trên vốn chủ sở hữu ROE (%) (nhập số, ví dụ 20).',
    '[]'::jsonb,
    NULL,
    'ROE = \frac{\text{Lợi nhuận sau thuế}}{\text{Vốn chủ sở hữu}} \times 100\%',
    NULL,
    ARRAY['TCDN', 'roe'],
    'seed-tcdn-01'
  ),
  (
    '30000000-0000-4000-8000-000000000024',
    '10000000-0000-4000-8000-000000000010',
    NULL,
    'multiple_choice',
    'easy',
    'approved',
    'Mô hình Marketing Mix 4P truyền thống bao gồm những yếu tố nào?',
    '[{"key":"A","text":"Product (Sản phẩm)"},{"key":"B","text":"Price (Giá cả)"},{"key":"C","text":"Place (Phân phối)"},{"key":"D","text":"Promotion (Xúc tiến)"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['MKT', '4p'],
    'seed-mkt-01'
  ),
  (
    '30000000-0000-4000-8000-000000000025',
    '10000000-0000-4000-8000-000000000015',
    NULL,
    'true_false',
    'medium',
    'approved',
    'Trong kiểm định giả thuyết thống kê, khi giá trị p-value nhỏ hơn mức ý nghĩa alpha (ví dụ p < 0.05), ta bác bỏ giả thuyết không H0.',
    '[{"key":"true","text":"Đúng"},{"key":"false","text":"Sai"}]'::jsonb,
    NULL, NULL, NULL,
    ARRAY['XSTK', 'kiem-dinh'],
    'seed-xstk-01'
  ),
  (
    '30000000-0000-4000-8000-000000000026',
    '10000000-0000-4000-8000-000000000011',
    NULL,
    'case_study',
    'hard',
    'approved',
    'Trong tình huống trên, chiến lược cạnh tranh tổng quát nào theo Michael Porter mà hãng hàng không giá rẻ đang theo đuổi?',
    '[{"key":"A","text":"Chiến lược Dẫn đầu chi phí (Cost Leadership)"},{"key":"B","text":"Chiến lược Khác biệt hóa cao cấp (Differentiation)"},{"key":"C","text":"Chiến lược Đa dạng hóa đồng tâm"},{"key":"D","text":"Chiến lược Thu hẹp giải thể"}]'::jsonb,
    NULL, NULL,
    'Hãng hàng không VietBudget khai thác duy nhất một dòng máy bay thân hẹp để tối ưu chi phí bảo trì, sử dụng sân bay phụ có phí đỗ thấp, bán vé trực tuyến 100% và tách riêng phí hành lý ký gửi để đưa ra mức giá vé thấp hơn 35% so với các hãng truyền thống.',
    ARRAY['QTCL', 'porter', 'case-study'],
    'seed-qtcl-01'
  )
ON CONFLICT (id) DO NOTHING;

-- 1:1 Protected Answers & Explanations
INSERT INTO public.question_solutions (question_id, correct_answer, explanation, knowledge_points)
VALUES
  ('30000000-0000-4000-8000-000000000001', '{"value":"B"}'::jsonb, 'Theo mô hình 3 kỹ năng của Robert Katz, nhà quản trị cấp cao cần kỹ năng tư duy (nhận thức tổng thể, hoạch định chiến lược) ở mức cao nhất.', ARRAY['Kỹ năng tư duy', 'Cấp bậc quản trị']),
  ('30000000-0000-4000-8000-000000000002', '{"values":["A","C","D"]}'::jsonb, 'Nhóm vai trò Thông tin gồm Monitor (Thu thập), Disseminator (Truyền đạt) và Spokesperson (Phát ngôn). Negotiator thuộc nhóm Quyết định.', ARRAY['10 vai trò Mintzberg']),
  ('30000000-0000-4000-8000-000000000003', '{"value":true}'::jsonb, 'Đúng. Nguyên tắc thống nhất mệnh lệnh của Fayol nhằm tránh xung đột chỉ thị cho nhân viên.', ARRAY['14 nguyên tắc Fayol']),
  ('30000000-0000-4000-8000-000000000004', '{"accepted":["tâm lý xã hội","tâm lý - xã hội","hành vi","tâm lý"]}'::jsonb, 'Thí nghiệm Hawthorne chứng minh yếu tố tâm lý, sự quan tâm và nhóm xã hội ảnh hưởng mạnh tới năng suất.', ARRAY['Trường phái tâm lý - xã hội', 'Elton Mayo']),
  ('30000000-0000-4000-8000-000000000005', '{"value":"C"}'::jsonb, 'Lạm phát thuộc môi trường vĩ mô (chữ E - Economic trong PESTEL), không nằm trong 5 áp lực ngành của Porter.', ARRAY['PESTEL', '5 áp lực Porter']),
  ('30000000-0000-4000-8000-000000000006', '{"value":"B"}'::jsonb, 'Chi phí gia nhập thấp khiến 8 thương hiệu mới tham gia nhanh chóng, gia tăng cạnh tranh trực tiếp và bào mòn biên lợi nhuận.', ARRAY['5 áp lực Porter', 'Rào cản gia nhập']),
  ('30000000-0000-4000-8000-000000000007', '{"accepted":["200","200 triệu"],"numeric_value":200,"tolerance":0.01}'::jsonb, 'EMV = 0.6 * 400 + 0.4 * (-100) = 240 - 40 = 200 triệu đồng.', ARRAY['EMV', 'Ra quyết định trong rủi ro']),
  ('30000000-0000-4000-8000-000000000008', '{"value":"B"}'::jsonb, 'Herbert Simon chỉ ra rằng nhà quản trị chọn phương án thỏa mãn (satisficing) vì không thể có đủ thông tin và thời gian vô hạn.', ARRAY['Hợp lý giới hạn', 'Herbert Simon']),
  ('30000000-0000-4000-8000-000000000009', '{"values":["A","B"]}'::jsonb, 'SMART gồm Specific (Cụ thể), Measurable (Đo lường được), Achievable, Relevant, Time-bound.', ARRAY['Mục tiêu SMART']),
  ('30000000-0000-4000-8000-000000000010', '{"rubric":"Nêu được khái niệm MBO (quản trị theo mục tiêu có sự tham gia của cấp dưới) và tối thiểu 3 lợi ích (rõ mục tiêu, tăng động lực, công bằng đánh giá, phối hợp tốt).","keywords":["mục tiêu","tham gia","động lực","đánh giá"]}'::jsonb, 'MBO (Peter Drucker) giúp liên kết mục tiêu cá nhân với mục tiêu tổ chức, nâng cao cam kết và minh bạch hóa đánh giá kết quả.', ARRAY['MBO', 'Peter Drucker']),
  ('30000000-0000-4000-8000-000000000011', '{"value":"B"}'::jsonb, 'Cơ cấu ma trận kết hợp chuyên môn hóa theo chức năng với sự linh hoạt theo dự án/sản phẩm.', ARRAY['Cơ cấu ma trận']),
  ('30000000-0000-4000-8000-000000000012', '{"value":true}'::jsonb, 'Đúng. Khi mỗi quản lý giám sát nhiều nhân viên hơn, tổ chức cần ít tầng quản lý trung gian hơn.', ARRAY['Tầm hạn quản trị']),
  ('30000000-0000-4000-8000-000000000013', '{"value":"C"}'::jsonb, 'Sự công nhận, thành tựu, bản chất công việc và cơ hội thăng tiến thuộc nhóm Nhân tố động viên.', ARRAY['Thuyết hai nhân tố Herzberg']),
  ('30000000-0000-4000-8000-000000000014', '{"value":"D"}'::jsonb, 'Bậc cao nhất trong tháp nhu cầu 5 bậc của Maslow là Nhu cầu tự thể hiện bản thân (Self-actualization).', ARRAY['Tháp Maslow']),
  ('30000000-0000-4000-8000-000000000015', '{"value":"A"}'::jsonb, 'Kiểm tra đầu vào trước khi sản xuất giúp ngăn ngừa lỗi trước khi phát sinh, là kiểm soát lường trước.', ARRAY['Kiểm soát lường trước']),
  ('30000000-0000-4000-8000-000000000016', '{"values":["A","B","C","D"]}'::jsonb, 'Balanced Scorecard đánh giá toàn diện 4 khía cạnh: Tài chính, Khách hàng, Quy trình nội bộ và Học hỏi & Phát triển.', ARRAY['Balanced Scorecard']),
  ('30000000-0000-4000-8000-000000000017', '{"accepted":["-2","-2.0"],"numeric_value":-2,"tolerance":0.01}'::jsonb, 'Ed = (-20%) / (+10%) = -2.', ARRAY['Độ co giãn cầu theo giá']),
  ('30000000-0000-4000-8000-000000000018', '{"value":"A"}'::jsonb, 'Doanh nghiệp cạnh tranh hoàn hảo là người chấp nhận giá nên P = MR; tối đa hóa lợi nhuận khi MR = MC tức P = MC.', ARRAY['Cạnh tranh hoàn hảo']),
  ('30000000-0000-4000-8000-000000000019', '{"accepted":["4"],"numeric_value":4,"tolerance":0.01}'::jsonb, 'k = 1 / (1 - 0.75) = 1 / 0.25 = 4.', ARRAY['Số nhân chi tiêu']),
  ('30000000-0000-4000-8000-000000000020', '{"value":"B"}'::jsonb, 'Chính sách tài khóa mở rộng sử dụng công cụ tăng chi tiêu chính phủ (G) và/hoặc giảm thuế (T).', ARRAY['Chính sách tài khóa']),
  ('30000000-0000-4000-8000-000000000021', '{"value":"B"}'::jsonb, 'Đa cộng tuyến xảy ra khi các biến giải thích tương quan tuyến tính cao với nhau, làm sai số chuẩn lớn.', ARRAY['Đa cộng tuyến']),
  ('30000000-0000-4000-8000-000000000022', '{"accepted":["vốn chủ sở hữu","vcsh","nguồn vốn chủ sở hữu"]}'::jsonb, 'Phương trình kế toán cơ bản: Tài sản = Nợ phải trả + Vốn chủ sở hữu.', ARRAY['Phương trình kế toán']),
  ('30000000-0000-4000-8000-000000000023', '{"accepted":["20","20%"],"numeric_value":20,"tolerance":0.01}'::jsonb, 'ROE = (300 / 1500) * 100% = 20%.', ARRAY['ROE']),
  ('30000000-0000-4000-8000-000000000024', '{"values":["A","B","C","D"]}'::jsonb, '4P gồm Product, Price, Place và Promotion.', ARRAY['Marketing Mix 4P']),
  ('30000000-0000-4000-8000-000000000025', '{"value":true}'::jsonb, 'Đúng. Khi p-value < alpha, bằng chứng mẫu đủ mạnh để bác bỏ H0 ở mức ý nghĩa alpha.', ARRAY['Kiểm định giả thuyết']),
  ('30000000-0000-4000-8000-000000000026', '{"value":"A"}'::jsonb, 'Đồng bộ đội bay, tối ưu sân bay phụ và tách dịch vụ bổ sung là biểu hiện điển hình của chiến lược Dẫn đầu chi phí.', ARRAY['Chiến lược Porter'])
ON CONFLICT (question_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. 4 Configured Sample Exams for Quản trị học (TP1, TP2, TP3, Final)
-- ----------------------------------------------------------------------------
INSERT INTO public.exams (
  id, subject_id, exam_area, title, description, chapter_ids,
  question_count, duration_minutes, passing_score, difficulty,
  shuffle_questions, shuffle_options, max_attempts, answer_display_mode,
  exam_mode, auto_submit_on_timeout, is_published
)
VALUES
  (
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'tp1',
    'Kiểm tra Thành phần 1 — Nền tảng & Tư tưởng Quản trị',
    'Phạm vi do Admin cấu hình: Chương 1 và Chương 2 (cho phép chế độ luyện tập hoặc thi).',
    ARRAY[
      '20000000-0000-4000-8000-000000000001'::uuid,
      '20000000-0000-4000-8000-000000000002'::uuid
    ],
    4,
    15,
    5.00,
    'mixed',
    true,
    true,
    NULL,
    'immediate',
    'practice',
    true,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'tp2',
    'Kiểm tra Thành phần 2 — Môi trường, Quyết định & Hoạch định',
    'Phạm vi do Admin cấu hình: Chương 3, Chương 4 và Chương 5.',
    ARRAY[
      '20000000-0000-4000-8000-000000000003'::uuid,
      '20000000-0000-4000-8000-000000000004'::uuid,
      '20000000-0000-4000-8000-000000000005'::uuid
    ],
    6,
    20,
    5.00,
    'mixed',
    true,
    true,
    3,
    'after_submit',
    'exam',
    true,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'tp3',
    'Kiểm tra Thành phần 3 — Tổ chức, Lãnh đạo & Kiểm soát',
    'Phạm vi do Admin cấu hình: Chương 6, Chương 7 và Chương 8.',
    ARRAY[
      '20000000-0000-4000-8000-000000000006'::uuid,
      '20000000-0000-4000-8000-000000000007'::uuid,
      '20000000-0000-4000-8000-000000000008'::uuid
    ],
    6,
    20,
    5.00,
    'mixed',
    true,
    true,
    3,
    'after_submit',
    'exam',
    true,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    'final',
    'Thi Kết thúc học phần — Quản trị học (Tổng hợp 8 chương)',
    'Đề thi tổng hợp toàn bộ 8 chương học phần Quản trị học theo cấu hình Admin.',
    ARRAY[
      '20000000-0000-4000-8000-000000000001'::uuid,
      '20000000-0000-4000-8000-000000000002'::uuid,
      '20000000-0000-4000-8000-000000000003'::uuid,
      '20000000-0000-4000-8000-000000000004'::uuid,
      '20000000-0000-4000-8000-000000000005'::uuid,
      '20000000-0000-4000-8000-000000000006'::uuid,
      '20000000-0000-4000-8000-000000000007'::uuid,
      '20000000-0000-4000-8000-000000000008'::uuid
    ],
    16,
    45,
    5.00,
    'mixed',
    true,
    true,
    2,
    'after_submit',
    'exam',
    true,
    true
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. 18 Glossary Terms
-- ----------------------------------------------------------------------------
INSERT INTO public.glossary_terms (id, subject_id, chapter_id, term, english_term, definition, formula_latex, example)
VALUES
  ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Hiệu suất', 'Efficiency', 'Làm việc đúng cách: tối thiểu hóa chi phí nguồn lực đầu vào để tạo ra một đơn vị đầu ra.', '\text{Efficiency} = \frac{\text{Output}}{\text{Input}}', 'Giảm 12% điện năng tiêu thụ trên mỗi sản phẩm.'),
  ('50000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Hiệu quả', 'Effectiveness', 'Làm đúng việc: mức độ tổ chức đạt được các mục tiêu chiến lược và kết quả kỳ vọng.', NULL, 'Đạt 105% mục tiêu doanh thu quý IV.'),
  ('50000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', 'Phân tích PESTEL', 'PESTEL Analysis', 'Khung phân tích 6 nhóm yếu tố vĩ mô: Chính trị, Kinh tế, Xã hội, Công nghệ, Môi trường, Pháp lý.', NULL, 'Đánh giá tác động của thuế carbon đến ngành dệt may.'),
  ('50000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004', 'Hợp lý giới hạn', 'Bounded Rationality', 'Mô tả việc con người ra quyết định thỏa mãn trong phạm vi giới hạn về thông tin, thời gian và năng lực xử lý.', NULL, 'Chọn nhà cung cấp đạt ngưỡng chất lượng thay vì khảo sát toàn cầu.'),
  ('50000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000005', 'Quản trị theo mục tiêu', 'Management by Objectives (MBO)', 'Hệ thống quản trị liên kết mục tiêu tổ chức với mục tiêu cá nhân thông qua sự thống nhất giữa cấp trên và cấp dưới.', NULL, 'Đánh giá nhân viên kinh doanh dựa trên KPI doanh số đã ký đầu kỳ.'),
  ('50000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000006', 'Tầm hạn quản trị', 'Span of Control', 'Số lượng nhân viên cấp dưới báo cáo trực tiếp cho một nhà quản trị.', NULL, 'Trưởng phòng bán hàng quản lý trực tiếp 8 chuyên viên.'),
  ('50000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000007', 'Nhân tố duy trì', 'Hygiene Factors', 'Các yếu tố môi trường làm việc theo Herzberg giúp phòng tránh bất mãn nhưng không tự tạo động lực bứt phá.', NULL, 'Mức lương cơ bản, chính sách nghỉ phép, điều hòa văn phòng.'),
  ('50000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000008', 'Thẻ điểm cân bằng', 'Balanced Scorecard (BSC)', 'Hệ thống đo lường hiệu suất chiến lược gồm 4 khía cạnh: Tài chính, Khách hàng, Quy trình nội bộ, Học hỏi & Phát triển.', NULL, 'Kết hợp tỷ lệ giữ chân khách hàng với biên lợi nhuận ròng.'),
  ('50000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000002', NULL, 'Chi phí cơ hội', 'Opportunity Cost', 'Giá trị của phương án tốt nhất bị bỏ qua khi đưa ra một sự lựa chọn kinh tế.', NULL, 'Chi phí cơ hội của việc đi học đại học bao gồm tiền lương bị bỏ lỡ nếu đi làm.'),
  ('50000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000002', NULL, 'Độ co giãn của cầu theo giá', 'Price Elasticity of Demand', 'Tỷ lệ phần trăm thay đổi của lượng cầu khi giá hàng hóa thay đổi 1%.', 'E_d = \frac{\%\Delta Q_d}{\%\Delta P}', 'Xăng dầu thường có cầu ít co giãn theo giá trong ngắn hạn.'),
  ('50000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000003', NULL, 'Tổng sản phẩm quốc nội', 'Gross Domestic Product (GDP)', 'Tổng giá trị thị trường của tất cả hàng hóa và dịch vụ cuối cùng được sản xuất trong phạm vi lãnh thổ quốc gia trong một thời kỳ.', 'GDP = C + I + G + NX', 'Tính GDP theo phương pháp chi tiêu.'),
  ('50000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000003', NULL, 'Chính sách tài khóa', 'Fiscal Policy', 'Việc Chính phủ điều chỉnh chi tiêu công (G) và thuế (T) nhằm ổn định kinh tế vĩ mô.', NULL, 'Giảm thuế VAT xuống 8% để kích cầu tiêu dùng.'),
  ('50000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000004', NULL, 'Phương pháp OLS', 'Ordinary Least Squares', 'Phương pháp bình phương nhỏ nhất ước lượng các tham số hồi quy sao cho tổng bình phương phần dư là nhỏ nhất.', '\min \sum_{i=1}^n e_i^2', 'Ước lượng hàm tiêu dùng Keynes từ số liệu mẫu.'),
  ('50000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000005', NULL, 'Nguyên tắc giá gốc', 'Historical Cost Principle', 'Tài sản phải được ghi nhận theo giá tại thời điểm hình thành tài sản chứ không theo giá thị trường hiện tại.', NULL, 'Ghi nhận máy móc theo hóa đơn mua cộng chi phí vận chuyển lắp đặt.'),
  ('50000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000007', NULL, 'Giá trị hiện tại thuần', 'Net Present Value (NPV)', 'Tổng giá trị hiện tại của dòng tiền thuần dự án trừ đi vốn đầu tư ban đầu.', 'NPV = \sum_{t=1}^{n} \frac{CF_t}{(1+r)^t} - CF_0', 'Chấp nhận dự án khi NPV > 0.'),
  ('50000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000007', NULL, 'Chi phí vốn bình quân gia quyền', 'Weighted Average Cost of Capital (WACC)', 'Tỷ suất sinh lời tối thiểu mà doanh nghiệp phải tạo ra để đáp ứng kỳ vọng của chủ nợ và cổ đông.', 'WACC = w_d r_d (1 - T) + w_e r_e', 'Dùng WACC làm lãi suất chiết khấu thẩm định dự án mở rộng.'),
  ('50000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000000010', NULL, 'Chiến lược STP', 'Segmentation - Targeting - Positioning', 'Ba bước cốt lõi của marketing chiến lược: Phân khúc thị trường, Lựa chọn thị trường mục tiêu và Định vị.', NULL, 'VinFast định vị thương hiệu xe điện thông minh cho khách hàng đô thị.'),
  ('50000000-0000-4000-8000-000000000018', '10000000-0000-4000-8000-000000000012', NULL, 'Lượng đặt hàng kinh tế tối ưu', 'Economic Order Quantity (EOQ)', 'Mức sản lượng đặt hàng giúp tối thiểu hóa tổng chi phí đặt hàng và chi phí lưu kho.', 'EOQ = \sqrt{\frac{2DS}{H}}', 'Tối ưu hóa tồn kho nguyên liệu cho nhà máy sản xuất.')
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. 18 Public Flashcards
-- ----------------------------------------------------------------------------
INSERT INTO public.flashcards (id, subject_id, chapter_id, user_id, front_text, back_text, hint, formula_latex, is_public)
VALUES
  ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', NULL, '4 chức năng cơ bản của Quản trị là gì?', 'Hoạch định (Planning), Tổ chức (Organizing), Lãnh đạo (Leading), Kiểm soát (Controlling).', 'P-O-L-C', NULL, true),
  ('60000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', NULL, 'Phân biệt Hiệu suất và Hiệu quả trong quản trị?', 'Hiệu suất = làm đúng cách (tối ưu đầu vào/đầu ra). Hiệu quả = làm đúng việc (đạt được mục tiêu).', 'Efficiency vs Effectiveness', '\text{Hiệu suất} = \frac{\text{Output}}{\text{Input}}', true),
  ('60000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', NULL, '3 nhóm kỹ năng của Robert Katz gồm những gì?', 'Kỹ năng kỹ thuật, Kỹ năng nhân sự và Kỹ năng tư duy (nhận thức).', 'Kỹ năng nhân sự quan trọng ở mọi cấp', NULL, true),
  ('60000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', NULL, 'Ai là tác giả của 14 nguyên tắc quản trị hành chính?', 'Henri Fayol (trường phái Quản trị hành chính cổ điển).', 'Khác với Taylor (Quản trị khoa học)', NULL, true),
  ('60000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', NULL, 'Giả định cốt lõi của Thuyết X và Thuyết Y (McGregor)?', 'Thuyết X: nhân viên lười, né trách nhiệm, cần kiểm soát chặt. Thuyết Y: nhân viên chủ động, sáng tạo, thích tự chủ.', 'Douglas McGregor', NULL, true),
  ('60000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', NULL, '6 yếu tố trong mô hình PESTEL là gì?', 'Political (Chính trị), Economic (Kinh tế), Social (Xã hội), Technological (Công nghệ), Environmental (Môi trường), Legal (Pháp lý).', 'Môi trường vĩ mô', NULL, true),
  ('60000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', NULL, '5 áp lực cạnh tranh của Michael Porter?', 'Đối thủ hiện tại, Đối thủ tiềm ẩn, Nhà cung cấp, Khách hàng, Sản phẩm thay thế.', 'Phân tích ngành', NULL, true),
  ('60000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004', NULL, 'Công thức tính Giá trị tiền tệ kỳ vọng (EMV)?', 'Tổng tích giữa xác suất và kết quả của từng trạng thái tự nhiên.', 'Ra quyết định trong điều kiện rủi ro', 'EMV = \sum_{i=1}^{n} P_i \times V_i', true),
  ('60000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000005', NULL, '5 chữ cái trong nguyên tắc đặt mục tiêu SMART?', 'Specific (Cụ thể), Measurable (Đo lường được), Achievable (Khả thi), Relevant (Phù hợp), Time-bound (Có thời hạn).', 'Chuẩn mục tiêu hoạch định', NULL, true),
  ('60000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000006', NULL, 'Ưu và nhược điểm chính của cơ cấu ma trận?', 'Ưu: Tối ưu chuyên gia, linh hoạt theo dự án. Nhược: Nhân viên chịu 2 tuyến chỉ huy dễ xung đột quyền hạn.', 'Matrix structure', NULL, true),
  ('60000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000007', NULL, 'Công thức Thuyết Kỳ vọng của Victor Vroom?', 'Động lực = Kỳ vọng (E) × Công cụ (I) × Giá trị phần thưởng (V). Nếu 1 nhân tố = 0 thì động lực = 0.', 'Expectancy Theory', 'M = E \times I \times V', true),
  ('60000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000008', NULL, '3 hình thức kiểm soát theo thời điểm là gì?', 'Kiểm soát lường trước (Feedforward), Kiểm soát đồng thời (Concurrent), Kiểm soát phản hồi (Feedback).', 'Trước - Trong - Sau', NULL, true),
  ('60000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000002', NULL, NULL, 'Khi |Ed| > 1 thì cầu có tính chất gì?', 'Cầu co giãn nhiều theo giá; khi giảm giá, tổng doanh thu (TR) tăng.', 'Kinh tế vi mô', 'E_d = \frac{\%\Delta Q_d}{\%\Delta P}', true),
  ('60000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000003', NULL, NULL, '4 thành phần của GDP theo phương pháp chi tiêu?', 'Tiêu dùng hộ gia đình (C), Đầu tư tư nhân (I), Chi tiêu chính phủ (G) và Xuất khẩu ròng (NX).', 'Kinh tế vĩ mô', 'GDP = C + I + G + (X - M)', true),
  ('60000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000005', NULL, NULL, 'Kết cấu chung của tài khoản Tài sản trong kế toán?', 'Ghi Nợ khi tăng, ghi Có khi giảm; số dư cuối kỳ nằm bên Nợ.', 'Nguyên lý kế toán', NULL, true),
  ('60000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000007', NULL, NULL, 'Quy tắc ra quyết định đầu tư theo NPV và IRR?', 'Chấp nhận dự án độc lập khi NPV > 0 hoặc IRR > WACC.', 'Tài chính doanh nghiệp', 'NPV = \sum_{t=1}^n \frac{CF_t}{(1+r)^t} - CF_0', true),
  ('60000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000000010', NULL, NULL, 'Khác biệt giữa 4P và 7P trong Marketing dịch vụ?', '7P bổ sung thêm 3P: People (Con người), Process (Quy trình) và Physical Evidence (Cơ sở vật chất hữu hình).', 'Marketing dịch vụ', NULL, true),
  ('60000000-0000-4000-8000-000000000018', '10000000-0000-4000-8000-000000000004', NULL, NULL, 'Hệ số xác định R² trong mô hình hồi quy có ý nghĩa gì?', 'Đo lường tỷ lệ phần trăm biến thiên của biến phụ thuộc Y được giải thích bởi các biến độc lập X trong mô hình.', 'Kinh tế lượng', 'R^2 = \frac{ESS}{TSS} = 1 - \frac{RSS}{TSS}', true)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 7. 8 Achievement Badges
-- ----------------------------------------------------------------------------
INSERT INTO public.achievement_badges (id, code, name, description, icon, criteria_type, criteria_value)
VALUES
  ('70000000-0000-4000-8000-000000000001', 'streak_3', 'Khởi động bền bỉ', 'Duy trì chuỗi học tập liên tục 3 ngày.', 'Flame', 'streak_days', 3),
  ('70000000-0000-4000-8000-000000000002', 'streak_7', 'Tuần lễ tập trung', 'Duy trì chuỗi học tập liên tục 7 ngày.', 'Award', 'streak_days', 7),
  ('70000000-0000-4000-8000-000000000003', 'streak_30', 'Kỷ luật thép', 'Duy trì chuỗi học tập liên tục 30 ngày.', 'Crown', 'streak_days', 30),
  ('70000000-0000-4000-8000-000000000004', 'first_exam', 'Bước vào trường thi', 'Hoàn thành bài kiểm tra hoặc luyện đề đầu tiên.', 'FileCheck2', 'exams_completed', 1),
  ('70000000-0000-4000-8000-000000000005', 'exam_veteran', 'Chinh chiến dày dạn', 'Hoàn thành 10 lượt làm bài thi được chấm điểm.', 'Medal', 'exams_completed', 10),
  ('70000000-0000-4000-8000-000000000006', 'high_achiever', 'Bảng vàng xuất sắc', 'Đạt điểm từ 9.00/10 trở lên trong một bài thi.', 'Trophy', 'exam_score_gte_9', 1),
  ('70000000-0000-4000-8000-000000000007', 'study_5h', 'Người học chăm chỉ', 'Tích lũy 300 phút (5 giờ) học tập tập trung.', 'Clock', 'study_minutes', 300),
  ('70000000-0000-4000-8000-000000000008', 'study_20h', 'Học giả Kinh tế', 'Tích lũy 1.200 phút (20 giờ) học tập tập trung.', 'GraduationCap', 'study_minutes', 1200)
ON CONFLICT (id) DO NOTHING;


