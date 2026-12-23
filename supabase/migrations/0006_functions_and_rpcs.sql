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
