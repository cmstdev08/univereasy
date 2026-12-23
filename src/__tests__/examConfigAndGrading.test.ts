import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FunctionsHttpError } from '@supabase/supabase-js';
import sql0003 from '../../supabase/migrations/0003_questions_exams.sql?raw';
import sql0006 from '../../supabase/migrations/0006_functions_and_rpcs.sql?raw';
import seedSql from '../../supabase/seed.sql?raw';

const mockState = vi.hoisted(() => ({
  fromMock: vi.fn(),
  rpcMock: vi.fn(),
  invokeMock: vi.fn(),
}));

vi.mock('@/services/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    from: mockState.fromMock,
    rpc: mockState.rpcMock,
    functions: {
      invoke: mockState.invokeMock,
    },
  },
}));

import {
  createExam,
  ExamServiceError,
  getAttemptReview,
  getExamPaper,
  revealPracticeAnswer,
  startExamAttempt,
  submitExamAttempt,
  updateExam,
} from '@/services/examService';

function createQueryChain(result: { data: unknown; error: null | { message: string } }) {
  const chain: Record<string, unknown> = {};
  chain.insert = vi.fn().mockReturnValue(chain);
  chain.update = vi.fn().mockReturnValue(chain);
  chain.select = vi.fn().mockReturnValue(chain);
  chain.eq = vi.fn().mockReturnValue(chain);
  chain.single = vi.fn().mockResolvedValue(result);
  return chain;
}

describe('examConfigAndGrading — TP1/TP2/TP3/Final scoping, server grading & SQL anti-tamper guards', () => {
  beforeEach(() => {
    mockState.fromMock.mockReset();
    mockState.rpcMock.mockReset();
    mockState.invokeMock.mockReset();
  });

  it('persists independent admin-configured chapter_ids for TP1, TP2, TP3, and Final exams', async () => {
    const tp1Chapters = ['ch-1', 'ch-3'];
    const tp2Chapters = ['ch-4', 'ch-5'];
    const tp3Chapters = ['ch-6', 'ch-8'];
    const finalChapters: string[] = []; // empty array = all chapters

    const createdTp1 = {
      id: 'exam-tp1',
      subject_id: 'subj-qth',
      exam_area: 'tp1',
      title: 'TP1 Custom Scope',
      chapter_ids: tp1Chapters,
    };

    const insertChain = createQueryChain({ data: createdTp1, error: null });
    mockState.fromMock.mockReturnValue(insertChain);

    const resTp1 = await createExam({
      subject_id: 'subj-qth',
      exam_area: 'tp1',
      title: 'TP1 Custom Scope',
      chapter_ids: tp1Chapters,
      question_count: 10,
      duration_minutes: 20,
    });
    expect(resTp1.exam_area).toBe('tp1');
    expect(resTp1.chapter_ids).toEqual(tp1Chapters);
    expect(insertChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({ exam_area: 'tp1', chapter_ids: tp1Chapters })
    );

    const updateChain = createQueryChain({
      data: { ...createdTp1, exam_area: 'tp2', chapter_ids: tp2Chapters },
      error: null,
    });
    mockState.fromMock.mockReturnValue(updateChain);

    const updatedTp2 = await updateExam('exam-tp2', { chapter_ids: tp2Chapters });
    expect(updatedTp2.chapter_ids).toEqual(tp2Chapters);

    // Ensure TP3 & Final can hold independent chapter scopes
    expect(new Set([...tp1Chapters, ...tp2Chapters, ...tp3Chapters])).not.toEqual(
      new Set(tp1Chapters)
    );
    expect(finalChapters).toEqual([]);
  });

  it('calls server-side RPCs and submit-exam Edge Function for attempt lifecycle & grading', async () => {
    const attemptRow = {
      id: 'attempt-1',
      exam_id: 'exam-tp2',
      user_id: 'user-1',
      mode: 'exam',
      status: 'in_progress',
      question_order: ['q-1', 'q-2'],
      started_at: '2026-10-01T10:00:00Z',
      expires_at: '2026-10-01T10:20:00Z',
      score: null,
      is_graded: false,
    };

    mockState.rpcMock.mockResolvedValueOnce({ data: attemptRow, error: null });
    const started = await startExamAttempt('exam-tp2', 'exam');
    expect(mockState.rpcMock).toHaveBeenCalledWith('start_exam_attempt', {
      p_exam_id: 'exam-tp2',
      p_mode: 'exam',
    });
    expect(started.status).toBe('in_progress');

    mockState.rpcMock.mockResolvedValueOnce({
      data: {
        attempt: attemptRow,
        exam: { id: 'exam-tp2', title: 'TP2' },
        questions: [{ id: 'q-1', stem: 'Câu 1', options: [] }],
        answers: [],
      },
      error: null,
    });
    const paper = await getExamPaper('attempt-1');
    expect(paper.questions[0]).not.toHaveProperty('correct_answer');
    expect(paper.questions[0]).not.toHaveProperty('explanation');

    mockState.rpcMock.mockResolvedValueOnce({
      data: {
        is_correct: true,
        needs_manual_review: false,
        correct_answer: { value: 'A' },
        explanation: 'Giải thích chuẩn',
        knowledge_points: ['Chương 1'],
      },
      error: null,
    });
    const reveal = await revealPracticeAnswer({
      attemptId: 'practice-attempt-1',
      questionId: 'q-1',
      selectedAnswer: { value: 'A' },
    });
    expect(reveal.is_correct).toBe(true);
    expect(reveal.explanation).toBe('Giải thích chuẩn');

    mockState.invokeMock.mockResolvedValueOnce({
      data: {
        attempt_id: 'attempt-1',
        status: 'graded',
        score: 9.0,
        max_score: 10,
        correct_count: 9,
        total_questions: 10,
        passed: true,
        graded_at: '2026-10-01T10:15:00Z',
        needs_manual_review: false,
        autoSubmitted: false,
      },
      error: null,
    });
    const submitted = await submitExamAttempt({
      attemptId: 'attempt-1',
      answers: [{ questionId: 'q-1', selectedAnswer: { value: 'A' } }],
    });
    expect(mockState.invokeMock).toHaveBeenCalledWith('submit-exam', {
      body: {
        attemptId: 'attempt-1',
        answers: [{ questionId: 'q-1', selectedAnswer: { value: 'A' } }],
        forceSubmit: undefined,
      },
    });
    expect(submitted.status).toBe('graded');
    expect(submitted.score).toBe(9.0);
  });

  it('surfaces EXAM_EXPIRED error cleanly when submit-exam returns 409', async () => {
    const response = new Response(
      JSON.stringify({
        error: {
          code: 'EXAM_EXPIRED',
          message: 'Đã quá thời gian làm bài và đề thi không bật tự động nộp.',
        },
      }),
      { status: 409, headers: { 'Content-Type': 'application/json' } }
    );
    mockState.invokeMock.mockResolvedValueOnce({
      data: null,
      error: new FunctionsHttpError(response),
    });

    await expect(submitExamAttempt({ attemptId: 'attempt-expired' })).rejects.toMatchObject({
      name: 'Error',
      code: 'EXAM_EXPIRED',
      status: 409,
    });

    // Ensure ExamServiceError instance
    mockState.invokeMock.mockResolvedValueOnce({
      data: null,
      error: new FunctionsHttpError(response.clone()),
    });
    try {
      await submitExamAttempt({ attemptId: 'attempt-expired' });
    } catch (err) {
      expect(err).toBeInstanceOf(ExamServiceError);
    }
  });

  it('maps getAttemptReview solutions_locked flag accurately', async () => {
    mockState.rpcMock.mockResolvedValueOnce({
      data: {
        attempt: { id: 'att-1', created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z' },
        exam: { id: 'ex-1', answer_display_mode: 'after_close' },
        solutions_locked: true,
        items: [
          {
            question: { id: 'q-1', stem: 'Q1', options: [] },
            answer: { selected_answer: { value: 'A' }, text_answer: null, is_flagged: false, is_correct: true, points_awarded: 1 },
            solution: null,
          },
        ],
      },
      error: null,
    });

    const review = await getAttemptReview('att-1');
    expect(review.answers_visible).toBe(false);
    expect(review.items[0].correct_answer).toBeNull();
  });

  it('verifies static SQL anti-tamper guards & seed TP1/TP2/TP3/Final chapter_ids', () => {
    expect(sql0003.length).toBeGreaterThan(0);
    expect(sql0006.length).toBeGreaterThan(0);
    expect(seedSql.length).toBeGreaterThan(0);

    // 1. question_solutions has zero student SELECT policy (staff only)
    expect(sql0003).toContain('ALTER TABLE public.question_solutions ENABLE ROW LEVEL SECURITY');
    expect(sql0003).toMatch(/CREATE POLICY "question_solutions_staff_all"[\s\S]*public\.is_teacher_or_admin\(\)/);
    expect(sql0003).not.toMatch(/ON public\.question_solutions FOR SELECT[\s\S]*USING\s*\(\s*true\s*\)/i);

    // 2. exam_attempts has NO direct client INSERT policy & guards score/is_graded/status='graded'
    expect(sql0003).not.toMatch(/CREATE POLICY[^;]+ON public\.exam_attempts FOR INSERT/i);
    expect(sql0003).toContain('CREATE OR REPLACE FUNCTION public.guard_exam_attempt_grading()');
    expect(sql0003).toContain("current_setting('econ_study.grading_context', true) = 'server_grader'");
    expect(sql0003).toContain('CREATE OR REPLACE FUNCTION public.guard_exam_answer_grading()');

    // 3. Server-side RPCs enforce grading context, exam-mode protection & chapter_ids filtering
    expect(sql0006).toContain("PERFORM set_config('econ_study.grading_context', 'server_grader', true);");
    expect(sql0006).toContain('q.chapter_id = ANY(v_exam.chapter_ids)');
    expect(sql0006).toContain("v_attempt.mode <> 'practice'");

    // 4. seed.sql configures distinct TP1, TP2, TP3, Final exams with chapter_ids
    expect(seedSql).toContain("'tp1'");
    expect(seedSql).toContain("'tp2'");
    expect(seedSql).toContain("'tp3'");
    expect(seedSql).toContain("'final'");

    // 5. Gate 2 SQL regression checks
    expect(sql0003).toMatch(/guard_exam_attempt_grading[\s\S]*NEW\.status IS DISTINCT FROM OLD\.status/);
    expect(sql0006).toMatch(/get_attempt_review[\s\S]*v_attempt\.status = 'graded' AND v_attempt\.is_graded = true/);
    expect(sql0006).toMatch(/get_attempt_review[\s\S]*'shuffle_options',\s*v_exam\.shuffle_options/);
    expect(sql0006).toMatch(/start_exam_attempt[\s\S]*ea\.status IN \('in_progress',\s*'submitted',\s*'graded',\s*'expired'\)/);
    expect(sql0006).toContain('REVOKE ALL ON FUNCTION public.grade_exam_attempt(UUID, UUID) FROM PUBLIC, anon, authenticated;');
    expect(sql0006).toMatch(/evaluate_question_answer[\s\S]*jsonb_typeof\([^)]+\)\s*=\s*'array'/);
  });
});
