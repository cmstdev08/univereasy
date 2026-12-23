import { FunctionsHttpError } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './supabase';
import type { MindmapNode, QuestionOption, QuestionType } from '@/types/domain';

export class AiServiceError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export type AiRequestPayload =
  | {
      action: 'generate_questions';
      subjectId: string;
      chapterId?: string | null;
      documentId?: string | null;
      topic?: string;
      count?: number;
      difficulty?: 'easy' | 'medium' | 'hard' | 'mixed';
      questionTypes?: Exclude<QuestionType, 'image_based'>[];
    }
  | {
      action: 'explain_question';
      questionId?: string;
      stem?: string;
      options?: QuestionOption[];
      userAnswer?: string;
    }
  | {
      action: 'summarize_chapter';
      chapterId?: string;
      title?: string;
      content?: string;
    }
  | {
      action: 'generate_flashcards';
      subjectId?: string;
      chapterId?: string;
      topic?: string;
      content?: string;
      count?: number;
    }
  | {
      action: 'generate_mindmap';
      chapterId?: string;
      topic?: string;
      content?: string;
    }
  | {
      action: 'extract_glossary';
      subjectId?: string;
      chapterId?: string;
      content?: string;
      topic?: string;
    }
  | {
      action: 'chat_document';
      documentId: string;
      query: string;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    }
  | {
      action: 'study_suggestions';
      subjectId?: string;
    };

export interface AiGenerateQuestionsResult {
  createdCount: number;
  status: 'pending_ai';
  questionIds: string[];
}

export interface AiExplainQuestionResult {
  explanation: string;
  keyConcept: string;
  relatedFormula?: string;
}

export interface AiSummarizeChapterResult {
  summaryMarkdown: string;
  keyTakeaways: string[];
}

export interface AiGeneratedFlashcard {
  front_text: string;
  back_text: string;
  hint?: string;
  formula_latex?: string | null;
}

export interface AiGenerateFlashcardsResult {
  cards: AiGeneratedFlashcard[];
}

export interface AiGenerateMindmapResult {
  root: MindmapNode;
}

export interface AiExtractedGlossaryTerm {
  term: string;
  english_term?: string;
  definition: string;
  formula_latex?: string | null;
  example?: string;
}

export interface AiExtractGlossaryResult {
  terms: AiExtractedGlossaryTerm[];
}

export interface AiChatDocumentCitation {
  pageOrSlide: number;
  label: string;
  excerpt: string;
}

export interface AiChatDocumentResult {
  answer: string;
  citations: AiChatDocumentCitation[];
}

export interface AiStudyRecommendation {
  title: string;
  reason: string;
  subjectId?: string | null;
  actionPath: string;
  priority: 'high' | 'medium' | 'low';
}

export interface AiStudySuggestionsResult {
  focusSummary: string;
  recommendations: AiStudyRecommendation[];
}

function mapStatusToVietnameseError(
  status: number,
  code?: string,
  serverMessage?: string
): AiServiceError {
  if (status === 503 || code === 'AI_NOT_CONFIGURED') {
    return new AiServiceError(
      'AI_NOT_CONFIGURED',
      serverMessage || 'Trợ lý AI chưa được cấu hình khóa API trên máy chủ Supabase.',
      503
    );
  }
  if (status === 429) {
    return new AiServiceError(
      code || 'RATE_LIMIT_EXCEEDED',
      serverMessage || 'Bạn đã gửi quá nhiều yêu cầu AI. Vui lòng chờ giây lát rồi thử lại.',
      429
    );
  }
  if (status === 403) {
    return new AiServiceError(
      code || 'FORBIDDEN',
      serverMessage || 'Bạn không có quyền sử dụng tính năng AI này hoặc đang trong kỳ thi chính thức.',
      403
    );
  }
  if (status === 504) {
    return new AiServiceError(
      code || 'AI_TIMEOUT',
      serverMessage || 'Yêu cầu AI vượt quá thời gian chờ. Vui lòng thử lại.',
      504
    );
  }
  return new AiServiceError(
    code || 'AI_ERROR',
    serverMessage || 'Không thể kết nối tới trợ lý AI lúc này.',
    status || 500
  );
}

export async function invokeAiAssistant<TResponse>(
  payload: AiRequestPayload
): Promise<TResponse> {
  if (!isSupabaseConfigured) {
    throw new AiServiceError(
      'SUPABASE_NOT_CONFIGURED',
      'Supabase chưa được cấu hình biến môi trường.',
      503
    );
  }

  const { data, error } = await supabase.functions.invoke<TResponse>('ai-assistant', {
    body: payload,
  });

  if (error) {
    if (error instanceof FunctionsHttpError && error.context instanceof Response) {
      const status = error.context.status;
      try {
        const json = (await error.context.clone().json()) as {
          error?: { code?: string; message?: string };
        };
        throw mapStatusToVietnameseError(status, json?.error?.code, json?.error?.message);
      } catch (inner) {
        if (inner instanceof AiServiceError) throw inner;
        throw mapStatusToVietnameseError(status);
      }
    }
    throw new AiServiceError(
      'AI_REQUEST_FAILED',
      error.message || 'Lỗi kết nối trợ lý AI.',
      500
    );
  }

  if (!data) {
    throw new AiServiceError('AI_EMPTY_RESPONSE', 'Trợ lý AI không trả về dữ liệu.', 502);
  }

  return data;
}

export function generateAiQuestions(
  payload: Omit<Extract<AiRequestPayload, { action: 'generate_questions' }>, 'action'>
): Promise<AiGenerateQuestionsResult> {
  return invokeAiAssistant<AiGenerateQuestionsResult>({
    action: 'generate_questions',
    ...payload,
  });
}

export function explainQuestionWithAi(
  payload: Omit<Extract<AiRequestPayload, { action: 'explain_question' }>, 'action'>
): Promise<AiExplainQuestionResult> {
  return invokeAiAssistant<AiExplainQuestionResult>({
    action: 'explain_question',
    ...payload,
  });
}

export function summarizeChapterWithAi(
  payload: Omit<Extract<AiRequestPayload, { action: 'summarize_chapter' }>, 'action'>
): Promise<AiSummarizeChapterResult> {
  return invokeAiAssistant<AiSummarizeChapterResult>({
    action: 'summarize_chapter',
    ...payload,
  });
}

export function generateFlashcardsWithAi(
  payload: Omit<Extract<AiRequestPayload, { action: 'generate_flashcards' }>, 'action'>
): Promise<AiGenerateFlashcardsResult> {
  return invokeAiAssistant<AiGenerateFlashcardsResult>({
    action: 'generate_flashcards',
    ...payload,
  });
}

export function generateMindmapWithAi(
  payload: Omit<Extract<AiRequestPayload, { action: 'generate_mindmap' }>, 'action'>
): Promise<AiGenerateMindmapResult> {
  return invokeAiAssistant<AiGenerateMindmapResult>({
    action: 'generate_mindmap',
    ...payload,
  });
}

export function extractGlossaryWithAi(
  payload: Omit<Extract<AiRequestPayload, { action: 'extract_glossary' }>, 'action'>
): Promise<AiExtractGlossaryResult> {
  return invokeAiAssistant<AiExtractGlossaryResult>({
    action: 'extract_glossary',
    ...payload,
  });
}

export function chatWithDocumentAi(
  payload: Omit<Extract<AiRequestPayload, { action: 'chat_document' }>, 'action'>
): Promise<AiChatDocumentResult> {
  return invokeAiAssistant<AiChatDocumentResult>({
    action: 'chat_document',
    ...payload,
  });
}

export function getAiStudySuggestions(
  subjectId?: string
): Promise<AiStudySuggestionsResult> {
  return invokeAiAssistant<AiStudySuggestionsResult>({
    action: 'study_suggestions',
    subjectId,
  });
}
