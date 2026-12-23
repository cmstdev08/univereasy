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
