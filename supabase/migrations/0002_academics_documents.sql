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
