import { FunctionsHttpError } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './supabase';
import type { Json } from '@/types/database';
import type {
  AttemptReviewItem,
  AttemptReviewResponse,
  CorrectAnswerPayload,
  Exam,
  ExamArea,
  ExamAttempt,
  ExamMode,
  ExamPaperQuestion,
  ExamPaperResponse,
  ExamQuestion,
  SelectedAnswerPayload,
  TableInsert,
  TableUpdate,
} from '@/types/domain';

function requireConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase chưa được cấu hình biến môi trường.');
  }
}

export interface ExamListFilters {
  subjectId?: string;
  examArea?: ExamArea | 'all';
  includeUnpublished?: boolean;
}

export interface SubmitExamAnswerInput {
  questionId: string;
  selectedAnswer?: SelectedAnswerPayload | null;
  textAnswer?: string | null;
  isFlagged?: boolean;
}

export interface SubmitExamResponse {
  attempt_id: string;
  status: string;
  score: number | null;
  max_score: number;
  correct_count: number;
  total_questions: number;
  passed: boolean | null;
  graded_at: string | null;
  needs_manual_review: boolean;
  autoSubmitted: boolean;
}

export interface ExamAttemptWithExam extends ExamAttempt {
  exam?: Pick<Exam, 'id' | 'title' | 'exam_area' | 'subject_id' | 'passing_score'> | null;
}

export class ExamServiceError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function extractEdgeError(error: unknown, fallbackMessage: string): Promise<ExamServiceError> {
  if (error instanceof FunctionsHttpError && error.context instanceof Response) {
    const status = error.context.status;
    try {
      const json = (await error.context.clone().json()) as {
        error?: { code?: string; message?: string };
      };
      if (json?.error?.message) {
        return new ExamServiceError(
          json.error.code || 'EDGE_ERROR',
          json.error.message,
          status
        );
      }
    } catch {
      // Ignore parse failure
    }
    return new ExamServiceError('EDGE_ERROR', fallbackMessage, status);
  }
  if (error instanceof Error) {
    return new ExamServiceError('EXAM_ERROR', error.message);
  }
  return new ExamServiceError('EXAM_ERROR', fallbackMessage);
}

export async function listExams(filters: ExamListFilters = {}): Promise<Exam[]> {
  if (!isSupabaseConfigured) return [];

  let query = supabase
    .from('exams')
    .select('*')
    .order('created_at', { ascending: false });

  if (!filters.includeUnpublished) {
    query = query.eq('is_published', true);
  }
  if (filters.subjectId) {
    query = query.eq('subject_id', filters.subjectId);
  }
  if (filters.examArea && filters.examArea !== 'all') {
    query = query.eq('exam_area', filters.examArea);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getExamById(examId: string): Promise<Exam | null> {
  if (!isSupabaseConfigured || !examId) return null;
  const { data, error } = await supabase
    .from('exams')
    .select('*')
    .eq('id', examId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function createExam(payload: TableInsert<'exams'>): Promise<Exam> {
  requireConfigured();
  const { data, error } = await supabase
    .from('exams')
    .insert({
      ...payload,
      chapter_ids: payload.chapter_ids ?? [],
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo đề thi mới.');
  }
  return data;
}

export async function updateExam(
  examId: string,
  payload: TableUpdate<'exams'>
): Promise<Exam> {
  requireConfigured();
  const { data, error } = await supabase
    .from('exams')
    .update(payload)
    .eq('id', examId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật đề thi.');
  }
  return data;
}

export async function deleteExam(examId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('exams').delete().eq('id', examId);
  if (error) throw new Error(error.message);
}

export async function listExamQuestions(examId: string): Promise<ExamQuestion[]> {
  if (!isSupabaseConfigured || !examId) return [];
  const { data, error } = await supabase
    .from('exam_questions')
    .select('*')
    .eq('exam_id', examId)
    .order('order_index', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function replaceExamQuestions(
  examId: string,
  items: Array<{ questionId: string; points?: number }>
): Promise<ExamQuestion[]> {
  requireConfigured();

  const { error: delError } = await supabase
    .from('exam_questions')
    .delete()
    .eq('exam_id', examId);
  if (delError) throw new Error(delError.message);

  if (items.length === 0) return [];

  const rows = items.map((item, idx) => ({
    exam_id: examId,
    question_id: item.questionId,
    order_index: idx + 1,
    points: item.points ?? 1,
  }));

  const { data, error } = await supabase
    .from('exam_questions')
    .insert(rows)
    .select('*');

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function startExamAttempt(
  examId: string,
  mode?: ExamMode
): Promise<ExamAttempt> {
  requireConfigured();
  const { data, error } = await supabase.rpc('start_exam_attempt', {
    p_exam_id: examId,
    p_mode: mode,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể bắt đầu lượt làm bài.');
  }

  return data;
}

export async function getExamPaper(attemptId: string): Promise<ExamPaperResponse> {
  requireConfigured();
  const { data, error } = await supabase.rpc('get_exam_paper', {
    p_attempt_id: attemptId,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tải đề thi.');
  }

  return data as unknown as ExamPaperResponse;
}

export async function autosaveExamAnswer(params: {
  attemptId: string;
  questionId: string;
  selectedAnswer?: SelectedAnswerPayload | null;
  textAnswer?: string | null;
  isFlagged?: boolean;
}): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('exam_answers').upsert(
    {
      attempt_id: params.attemptId,
      question_id: params.questionId,
      selected_answer: (params.selectedAnswer ?? null) as unknown as Json,
      text_answer: params.textAnswer ?? null,
      is_flagged: params.isFlagged ?? false,
      answered_at: new Date().toISOString(),
    },
    { onConflict: 'attempt_id,question_id' }
  );

  if (error) {
    throw new Error(error.message || 'Không thể tự động lưu câu trả lời.');
  }
}

export async function revealPracticeAnswer(params: {
  attemptId: string;
  questionId: string;
  selectedAnswer?: SelectedAnswerPayload | null;
  textAnswer?: string | null;
}) {
  requireConfigured();
  const { data, error } = await supabase.rpc('reveal_practice_answer', {
    p_attempt_id: params.attemptId,
    p_question_id: params.questionId,
    p_selected_answer: (params.selectedAnswer ?? null) as unknown as Json,
    p_text_answer: params.textAnswer ?? null,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể kiểm tra đáp án luyện tập.');
  }

  return data as unknown as {
    is_correct: boolean;
    needs_manual_review: boolean;
    correct_answer: CorrectAnswerPayload;
    explanation: string;
    knowledge_points: string[];
  };
}

export async function submitExamAttempt(params: {
  attemptId: string;
  answers?: SubmitExamAnswerInput[];
  forceSubmit?: boolean;
}): Promise<SubmitExamResponse> {
  requireConfigured();
  const { data, error } = await supabase.functions.invoke<SubmitExamResponse>('submit-exam', {
    body: {
      attemptId: params.attemptId,
      answers: params.answers,
      forceSubmit: params.forceSubmit,
    },
  });

  if (error) {
    throw await extractEdgeError(error, 'Không thể nộp bài thi. Vui lòng thử lại.');
  }
  if (!data) {
    throw new ExamServiceError('EMPTY_RESPONSE', 'Máy chủ không trả về kết quả chấm bài.', 500);
  }
  return data;
}

export async function getAttemptReview(attemptId: string): Promise<AttemptReviewResponse> {
  requireConfigured();
  const { data, error } = await supabase.rpc('get_attempt_review', {
    p_attempt_id: attemptId,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tải chi tiết bài làm.');
  }

  const raw = data as unknown as {
    attempt: ExamAttempt;
    exam: Exam;
    solutions_locked?: boolean;
    items?: Array<{
      question: ExamPaperQuestion;
      answer: {
        selected_answer: Json | null;
        text_answer: string | null;
        is_flagged: boolean;
        is_correct: boolean | null;
        points_awarded: number;
      } | null;
      solution: {
        correct_answer: CorrectAnswerPayload | null;
        explanation: string;
        knowledge_points: string[];
      } | null;
    }>;
  };

  const mappedItems: AttemptReviewItem[] = (raw.items ?? []).map((item) => ({
    question: item.question,
    answer: item.answer
      ? {
          id: `${raw.attempt.id}-${item.question.id}`,
          attempt_id: raw.attempt.id,
          question_id: item.question.id,
          selected_answer: item.answer.selected_answer,
          text_answer: item.answer.text_answer,
          is_flagged: item.answer.is_flagged,
          is_correct: item.answer.is_correct,
          points_awarded: item.answer.points_awarded,
          answered_at: raw.attempt.submitted_at ?? raw.attempt.created_at,
          updated_at: raw.attempt.updated_at,
        }
      : null,
    correct_answer: item.solution?.correct_answer ?? null,
    explanation: item.solution?.explanation ?? null,
    knowledge_points: item.solution?.knowledge_points ?? [],
  }));

  return {
    attempt: raw.attempt,
    exam: raw.exam,
    answers_visible: !raw.solutions_locked,
    items: mappedItems,
  };
}

export async function listUserExamAttempts(
  userId: string,
  examId?: string
): Promise<ExamAttemptWithExam[]> {
  if (!isSupabaseConfigured || !userId) return [];

  let query = supabase
    .from('exam_attempts')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (examId) {
    query = query.eq('exam_id', examId);
  }

  const { data: attempts, error } = await query;
  if (error) throw new Error(error.message);
  if (!attempts || attempts.length === 0) return [];

  const examIds = Array.from(new Set(attempts.map((a) => a.exam_id)));
  const { data: examsData } = await supabase
    .from('exams')
    .select('id, title, exam_area, subject_id, passing_score')
    .in('id', examIds);

  const examMap = new Map<
    string,
    Pick<Exam, 'id' | 'title' | 'exam_area' | 'subject_id' | 'passing_score'>
  >();
  for (const ex of examsData ?? []) {
    examMap.set(ex.id, ex);
  }

  return attempts.map((attempt) => ({
    ...attempt,
    exam: examMap.get(attempt.exam_id) ?? null,
  }));
}
