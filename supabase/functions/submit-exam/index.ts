import { z } from 'https://esm.sh/zod@3.23.8';
import { getCorsHeaders, handleCors } from '../_shared/cors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';
import { AppError, errorResponse, jsonResponse } from '../_shared/errors.ts';

const AnswerInputSchema = z.object({
  questionId: z.string().uuid(),
  selectedAnswer: z.unknown().nullable().optional(),
  textAnswer: z.string().nullable().optional(),
  isFlagged: z.boolean().optional(),
});

const SubmitExamSchema = z.object({
  attemptId: z.string().uuid(),
  answers: z.array(AnswerInputSchema).max(250).optional(),
  forceSubmit: z.boolean().optional(),
});

Deno.serve(async (req: Request) => {
  const corsPre = handleCors(req);
  if (corsPre) return corsPre;

  const corsHeaders = getCorsHeaders(req);

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Chỉ hỗ trợ phương thức POST.');
    }

    const auth = await requireAuth(req);
    await enforceRateLimit(auth.supabaseAdminClient, auth.user.id, 'submit-exam', 20, 60);

    const rawBody = await req.json().catch(() => {
      throw new AppError(400, 'INVALID_JSON', 'Nội dung JSON không hợp lệ.');
    });
    const parsed = SubmitExamSchema.parse(rawBody);

    const { data: attempt, error: attemptError } = await auth.supabaseAdminClient
      .from('exam_attempts')
      .select('id, exam_id, user_id, mode, status, question_order, started_at, expires_at, is_graded')
      .eq('id', parsed.attemptId)
      .single();

    if (attemptError || !attempt) {
      throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Không tìm thấy lượt làm bài.');
    }

    if (attempt.user_id !== auth.user.id) {
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền nộp lượt làm bài này.');
    }

    const { data: exam, error: examError } = await auth.supabaseAdminClient
      .from('exams')
      .select('id, auto_submit_on_timeout')
      .eq('id', attempt.exam_id)
      .single();

    if (examError || !exam) {
      throw new AppError(404, 'EXAM_NOT_FOUND', 'Không tìm thấy đề thi tương ứng.');
    }

    // Idempotent return if already graded
    if (attempt.is_graded || attempt.status === 'graded') {
      const { data: existingGrade, error: gradeErr } = await auth.supabaseAdminClient.rpc(
        'grade_exam_attempt',
        { p_attempt_id: attempt.id, p_caller_id: auth.user.id }
      );
      if (gradeErr) {
        throw new AppError(500, 'GRADE_ERROR', 'Không thể lấy kết quả chấm điểm.');
      }
      return jsonResponse({ ...(existingGrade as Record<string, unknown>), autoSubmitted: false }, 200, corsHeaders);
    }

    if (attempt.status === 'expired') {
      throw new AppError(409, 'EXAM_EXPIRED', 'Lượt làm bài đã hết hạn.');
    }

    if (attempt.status !== 'in_progress') {
      throw new AppError(409, 'ALREADY_SUBMITTED', 'Lượt làm bài này đã được nộp trước đó.');
    }

    const expiresAtMs = attempt.expires_at ? new Date(attempt.expires_at).getTime() : null;
    const graceDeadlineMs = expiresAtMs !== null ? expiresAtMs + 30_000 : null;
    const isPastGrace = graceDeadlineMs !== null && Date.now() > graceDeadlineMs;

    // Save final client answers ONLY when in_progress and within allowed time + 30s grace window
    if (attempt.status === 'in_progress' && !isPastGrace && parsed.answers && parsed.answers.length > 0) {
      const allowedQuestions = new Set<string>(Array.isArray(attempt.question_order) ? attempt.question_order : []);
      const validRows = parsed.answers
        .filter((ans) => allowedQuestions.has(ans.questionId))
        .map((ans) => ({
          attempt_id: attempt.id,
          question_id: ans.questionId,
          selected_answer: ans.selectedAnswer ?? null,
          text_answer: ans.textAnswer ?? null,
          is_flagged: ans.isFlagged ?? false,
          answered_at: new Date().toISOString(),
        }));

      if (validRows.length > 0) {
        const { error: upsertErr } = await auth.supabaseAdminClient
          .from('exam_answers')
          .upsert(validRows, { onConflict: 'attempt_id,question_id' });

        if (upsertErr) {
          throw new AppError(500, 'SAVE_ANSWERS_FAILED', 'Không thể lưu bài làm trước khi chấm điểm.');
        }
      }
    }

    if (isPastGrace && !exam.auto_submit_on_timeout) {
      await auth.supabaseAdminClient
        .from('exam_attempts')
        .update({ status: 'expired' })
        .eq('id', attempt.id)
        .eq('status', 'in_progress');

      throw new AppError(
        409,
        'EXAM_EXPIRED',
        'Đã quá thời gian làm bài và đề thi không bật tự động nộp.'
      );
    }

    const { data: graded, error: gradeError } = await auth.supabaseAdminClient.rpc(
      'grade_exam_attempt',
      {
        p_attempt_id: attempt.id,
        p_caller_id: auth.user.id,
      }
    );

    if (gradeError || !graded) {
      throw new AppError(500, 'GRADE_ERROR', 'Không thể chấm điểm bài thi lúc này.');
    }

    return jsonResponse(
      {
        ...(graded as Record<string, unknown>),
        autoSubmitted: isPastGrace && Boolean(exam.auto_submit_on_timeout),
      },
      200,
      corsHeaders
    );
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
