import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FunctionsHttpError } from '@supabase/supabase-js';

const mockState = vi.hoisted(() => ({
  invokeMock: vi.fn(),
}));

vi.mock('@/services/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    functions: {
      invoke: mockState.invokeMock,
    },
  },
}));

import {
  AiServiceError,
  chatWithDocumentAi,
  explainQuestionWithAi,
  generateAiQuestions,
} from '@/services/aiService';

describe('aiService — Edge Function invocation, 503/429 handling & pending_ai workflow', () => {
  beforeEach(() => {
    mockState.invokeMock.mockReset();
  });

  it('calls ai-assistant for generateAiQuestions and returns pending_ai status', async () => {
    mockState.invokeMock.mockResolvedValueOnce({
      data: {
        createdCount: 3,
        status: 'pending_ai',
        questionIds: ['q-ai-1', 'q-ai-2', 'q-ai-3'],
      },
      error: null,
    });

    const result = await generateAiQuestions({
      subjectId: 'subj-1',
      chapterId: 'ch-1',
      topic: 'Chức năng hoạch định',
      count: 3,
      difficulty: 'medium',
    });

    expect(mockState.invokeMock).toHaveBeenCalledWith('ai-assistant', {
      body: {
        action: 'generate_questions',
        subjectId: 'subj-1',
        chapterId: 'ch-1',
        topic: 'Chức năng hoạch định',
        count: 3,
        difficulty: 'medium',
      },
    });
    expect(result.status).toBe('pending_ai');
    expect(result.createdCount).toBe(3);
    expect(result.questionIds).toHaveLength(3);
  });

  it('handles 503 AI_NOT_CONFIGURED safely without leaking any secrets', async () => {
    const res = new Response(
      JSON.stringify({
        error: {
          code: 'AI_NOT_CONFIGURED',
          message: 'Trợ lý AI chưa được cấu hình AI_API_KEY trên máy chủ Supabase.',
        },
      }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    );
    mockState.invokeMock.mockResolvedValueOnce({
      data: null,
      error: new FunctionsHttpError(res),
    });

    try {
      await explainQuestionWithAi({ stem: 'Ma trận SWOT là gì?' });
      expect.fail('Expected AiServiceError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(AiServiceError);
      const aiErr = err as AiServiceError;
      expect(aiErr.status).toBe(503);
      expect(aiErr.code).toBe('AI_NOT_CONFIGURED');
      expect(aiErr.message).not.toMatch(/sk-[A-Za-z0-9]{10,}|SERVICE_ROLE/i);
    }
  });

  it('handles 429 rate limit and 403 official exam guard cleanly', async () => {
    const rateLimitRes = new Response(
      JSON.stringify({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Bạn đã gửi quá nhiều yêu cầu AI. Vui lòng thử lại sau.',
        },
      }),
      { status: 429, headers: { 'Content-Type': 'application/json' } }
    );
    mockState.invokeMock.mockResolvedValueOnce({
      data: null,
      error: new FunctionsHttpError(rateLimitRes),
    });

    await expect(
      chatWithDocumentAi({ documentId: 'doc-1', query: 'Tóm tắt trang 2' })
    ).rejects.toMatchObject({
      code: 'RATE_LIMIT_EXCEEDED',
      status: 429,
    });

    const forbiddenRes = new Response(
      JSON.stringify({
        error: {
          code: 'EXAM_IN_PROGRESS',
          message: 'Không thể dùng AI giải thích câu hỏi khi bạn đang làm bài thi chính thức.',
        },
      }),
      { status: 403, headers: { 'Content-Type': 'application/json' } }
    );
    mockState.invokeMock.mockResolvedValueOnce({
      data: null,
      error: new FunctionsHttpError(forbiddenRes),
    });

    await expect(explainQuestionWithAi({ questionId: 'q-1' })).rejects.toMatchObject({
      code: 'EXAM_IN_PROGRESS',
      status: 403,
    });
  });
});
