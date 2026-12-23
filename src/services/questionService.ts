import { isSupabaseConfigured, supabase } from './supabase';
import { buildQuestionMediaPath, uploadValidatedFile } from './storageService';
import type { ExportableQuestionItem } from './questionImportExport';
import {
  computeContentHash,
  findDuplicateQuestions,
  type DuplicateMatch,
} from '@/utils/duplicateDetector';
import type { ErrorReportStatus, Json } from '@/types/database';
import type {
  CorrectAnswerPayload,
  Question,
  QuestionDifficulty,
  QuestionErrorReport,
  QuestionOption,
  QuestionSolution,
  QuestionStatus,
  QuestionType,
  TableUpdate,
} from '@/types/domain';

function requireConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase chưa được cấu hình biến môi trường.');
  }
}

export interface QuestionListFilters {
  subjectId?: string;
  chapterId?: string;
  questionType?: QuestionType | 'all';
  difficulty?: QuestionDifficulty | 'all';
  status?: QuestionStatus | 'all';
  search?: string;
  tag?: string;
  page?: number;
  pageSize?: number;
}

export interface PaginatedQuestionsResult {
  items: Question[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ExportQuestionsFilters {
  subjectId?: string;
  chapterId?: string;
  questionType?: QuestionType | 'all';
  difficulty?: QuestionDifficulty | 'all';
  status?: QuestionStatus | 'all';
  search?: string;
  tag?: string;
  questionIds?: string[];
}

export interface CreateQuestionWithSolutionInput {
  subjectId: string;
  chapterId?: string | null;
  sourceDocumentId?: string | null;
  questionType: QuestionType;
  difficulty: QuestionDifficulty;
  status?: QuestionStatus;
  stem: string;
  options?: QuestionOption[];
  mediaPath?: string | null;
  mediaFile?: File | null;
  formulaLatex?: string | null;
  caseContext?: string | null;
  tags?: string[];
  createdBy?: string | null;
  approvedBy?: string | null;
  correctAnswer: CorrectAnswerPayload;
  explanation?: string;
  knowledgePoints?: string[];
}

export interface StudySolutionResult {
  question_id: string;
  correct_answer: CorrectAnswerPayload | null;
  explanation: string;
  knowledge_points: string[];
}

export async function listQuestions(
  filters: QuestionListFilters = {}
): Promise<PaginatedQuestionsResult> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.max(1, Math.min(100, filters.pageSize ?? 20));
  if (!isSupabaseConfigured) {
    return { items: [], total: 0, page, pageSize };
  }

  let query = supabase
    .from('questions')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false });

  if (filters.subjectId) {
    query = query.eq('subject_id', filters.subjectId);
  }
  if (filters.chapterId) {
    query = query.eq('chapter_id', filters.chapterId);
  }
  if (filters.questionType && filters.questionType !== 'all') {
    query = query.eq('question_type', filters.questionType);
  }
  if (filters.difficulty && filters.difficulty !== 'all') {
    query = query.eq('difficulty', filters.difficulty);
  }
  if (filters.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }
  if (filters.tag?.trim()) {
    query = query.contains('tags', [filters.tag.trim()]);
  }
  if (filters.search?.trim()) {
    const q = filters.search.trim();
    query = query.or(`stem.ilike.%${q}%,case_context.ilike.%${q}%`);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  query = query.range(from, to);

  const { data, count, error } = await query;
  if (error) throw new Error(error.message);

  return {
    items: data ?? [],
    total: count ?? 0,
    page,
    pageSize,
  };
}

interface ExportableQuestionQueryRow extends Question {
  question_solutions?:
    | Pick<QuestionSolution, 'correct_answer' | 'explanation' | 'knowledge_points'>
    | Array<Pick<QuestionSolution, 'correct_answer' | 'explanation' | 'knowledge_points'>>
    | null;
  chapters?:
    | { chapter_number: number }
    | Array<{ chapter_number: number }>
    | null;
}

export async function fetchExportableQuestions(
  filters: ExportQuestionsFilters = {}
): Promise<ExportableQuestionItem[]> {
  if (!isSupabaseConfigured) return [];

  let query = supabase
    .from('questions')
    .select('*, question_solutions(*), chapters(chapter_number)' as '*')
    .order('created_at', { ascending: false })
    .limit(2000);

  if (filters.questionIds && filters.questionIds.length > 0) {
    query = query.in('id', filters.questionIds);
  }
  if (filters.subjectId) {
    query = query.eq('subject_id', filters.subjectId);
  }
  if (filters.chapterId) {
    query = query.eq('chapter_id', filters.chapterId);
  }
  if (filters.questionType && filters.questionType !== 'all') {
    query = query.eq('question_type', filters.questionType);
  }
  if (filters.difficulty && filters.difficulty !== 'all') {
    query = query.eq('difficulty', filters.difficulty);
  }
  if (filters.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }
  if (filters.tag?.trim()) {
    query = query.contains('tags', [filters.tag.trim()]);
  }
  if (filters.search?.trim()) {
    const q = filters.search.trim();
    query = query.or(`stem.ilike.%${q}%,case_context.ilike.%${q}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as unknown as ExportableQuestionQueryRow[];
  return rows.map((row) => {
    const sol = Array.isArray(row.question_solutions)
      ? row.question_solutions[0]
      : row.question_solutions;
    const chap = Array.isArray(row.chapters) ? row.chapters[0] : row.chapters;

    return {
      question_type: row.question_type,
      difficulty: row.difficulty,
      status: row.status,
      chapter_number: chap?.chapter_number ?? null,
      stem: row.stem,
      options: Array.isArray(row.options) ? (row.options as unknown as QuestionOption[]) : [],
      correct_answer: (sol?.correct_answer as CorrectAnswerPayload | undefined) ?? { value: 'A' },
      explanation: sol?.explanation ?? '',
      knowledge_points: Array.isArray(sol?.knowledge_points) ? sol.knowledge_points : [],
      tags: row.tags ?? [],
      formula_latex: row.formula_latex,
      case_context: row.case_context,
      media_path: row.media_path,
    };
  });
}

export async function getQuestionById(questionId: string): Promise<Question | null> {
  if (!isSupabaseConfigured || !questionId) return null;
  const { data, error } = await supabase
    .from('questions')
    .select('*')
    .eq('id', questionId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function getQuestionSolutionForStaff(
  questionId: string
): Promise<QuestionSolution | null> {
  if (!isSupabaseConfigured || !questionId) return null;
  const { data, error } = await supabase
    .from('question_solutions')
    .select('*')
    .eq('question_id', questionId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function getQuestionStudySolution(
  questionId: string
): Promise<StudySolutionResult> {
  requireConfigured();
  const { data, error } = await supabase.rpc('get_question_study_solution', {
    p_question_id: questionId,
  });

  if (error) {
    throw new Error(error.message || 'Không thể tải đáp án cho câu hỏi này.');
  }

  const payload = (data ?? {}) as Record<string, unknown>;
  return {
    question_id: String(payload.question_id ?? questionId),
    correct_answer: (payload.correct_answer as CorrectAnswerPayload | null) ?? null,
    explanation: typeof payload.explanation === 'string' ? payload.explanation : '',
    knowledge_points: Array.isArray(payload.knowledge_points)
      ? payload.knowledge_points.map(String)
      : [],
  };
}

export async function checkQuestionDuplicates(
  subjectId: string,
  candidate: { stem: string; options?: QuestionOption[] },
  threshold = 0.85
): Promise<DuplicateMatch[]> {
  if (!isSupabaseConfigured || !subjectId || !candidate.stem.trim()) {
    return [];
  }

  const { data, error } = await supabase
    .from('questions')
    .select('id, stem, options, content_hash')
    .eq('subject_id', subjectId)
    .neq('status', 'archived')
    .limit(500);

  if (error) throw new Error(error.message);

  const existing = (data ?? []).map((row) => ({
    id: row.id,
    stem: row.stem,
    options: Array.isArray(row.options) ? (row.options as unknown as QuestionOption[]) : [],
    content_hash: row.content_hash,
  }));

  return findDuplicateQuestions(candidate, existing, threshold);
}

export async function uploadQuestionMedia(file: File): Promise<string> {
  const path = buildQuestionMediaPath(file.name);
  const res = await uploadValidatedFile({
    file,
    category: 'question_image',
    bucket: 'study-materials',
    path,
  });
  return res.path;
}

export async function createQuestionWithSolution(
  input: CreateQuestionWithSolutionInput
): Promise<Question> {
  requireConfigured();

  let resolvedMediaPath = input.mediaPath ?? null;
  if (input.mediaFile) {
    resolvedMediaPath = await uploadQuestionMedia(input.mediaFile);
  }

  const normalizedOptions = (input.options ?? []).map((opt) => ({
    key: opt.key.trim().toUpperCase(),
    text: opt.text.trim(),
  }));
  const contentHash = computeContentHash(input.stem, normalizedOptions);
  const status: QuestionStatus = input.status ?? 'approved';

  const { data: created, error: qError } = await supabase
    .from('questions')
    .insert({
      subject_id: input.subjectId,
      chapter_id: input.chapterId ?? null,
      source_document_id: input.sourceDocumentId ?? null,
      question_type: input.questionType,
      difficulty: input.difficulty,
      status,
      stem: input.stem.trim(),
      options: normalizedOptions as unknown as Json,
      media_path: resolvedMediaPath,
      formula_latex: input.formulaLatex?.trim() || null,
      case_context: input.caseContext?.trim() || null,
      tags: input.tags ?? [],
      content_hash: contentHash,
      created_by: input.createdBy ?? null,
      approved_by: status === 'approved' ? (input.approvedBy ?? input.createdBy ?? null) : null,
    })
    .select('*')
    .single();

  if (qError || !created) {
    throw new Error(qError?.message || 'Không thể tạo câu hỏi mới.');
  }

  const { error: solError } = await supabase.from('question_solutions').upsert(
    {
      question_id: created.id,
      correct_answer: input.correctAnswer as unknown as Json,
      explanation: input.explanation?.trim() ?? '',
      knowledge_points: input.knowledgePoints ?? [],
    },
    { onConflict: 'question_id' }
  );

  if (solError) {
    await supabase.from('questions').delete().eq('id', created.id);
    throw new Error(solError.message || 'Không thể lưu đáp án của câu hỏi.');
  }

  return created;
}

export async function updateQuestionWithSolution(
  questionId: string,
  input: Partial<CreateQuestionWithSolutionInput>
): Promise<Question> {
  requireConfigured();

  let resolvedMediaPath = input.mediaPath;
  if (input.mediaFile) {
    resolvedMediaPath = await uploadQuestionMedia(input.mediaFile);
  }

  const updatePayload: TableUpdate<'questions'> = {};
  if (input.subjectId !== undefined) updatePayload.subject_id = input.subjectId;
  if (input.chapterId !== undefined) updatePayload.chapter_id = input.chapterId;
  if (input.questionType !== undefined) updatePayload.question_type = input.questionType;
  if (input.difficulty !== undefined) updatePayload.difficulty = input.difficulty;
  if (input.status !== undefined) updatePayload.status = input.status;
  if (input.stem !== undefined) updatePayload.stem = input.stem.trim();
  if (input.options !== undefined) {
    updatePayload.options = input.options.map((opt) => ({
      key: opt.key.trim().toUpperCase(),
      text: opt.text.trim(),
    })) as unknown as Json;
  }
  if (resolvedMediaPath !== undefined) updatePayload.media_path = resolvedMediaPath;
  if (input.formulaLatex !== undefined) {
    updatePayload.formula_latex = input.formulaLatex?.trim() || null;
  }
  if (input.caseContext !== undefined) {
    updatePayload.case_context = input.caseContext?.trim() || null;
  }
  if (input.tags !== undefined) updatePayload.tags = input.tags;

  if (input.stem !== undefined || input.options !== undefined) {
    const existing = await getQuestionById(questionId);
    const nextStem = input.stem ?? existing?.stem ?? '';
    const nextOptions =
      input.options ??
      (Array.isArray(existing?.options) ? (existing.options as unknown as QuestionOption[]) : []);
    updatePayload.content_hash = computeContentHash(nextStem, nextOptions);
  }

  const { data: updated, error } = await supabase
    .from('questions')
    .update(updatePayload)
    .eq('id', questionId)
    .select('*')
    .single();

  if (error || !updated) {
    throw new Error(error?.message || 'Không thể cập nhật câu hỏi.');
  }

  if (
    input.correctAnswer !== undefined ||
    input.explanation !== undefined ||
    input.knowledgePoints !== undefined
  ) {
    const existingSol = await getQuestionSolutionForStaff(questionId);
    const { error: solError } = await supabase.from('question_solutions').upsert(
      {
        question_id: questionId,
        correct_answer: (input.correctAnswer ?? existingSol?.correct_answer ?? { value: 'A' }) as unknown as Json,
        explanation: input.explanation ?? existingSol?.explanation ?? '',
        knowledge_points: input.knowledgePoints ?? existingSol?.knowledge_points ?? [],
      },
      { onConflict: 'question_id' }
    );
    if (solError) {
      throw new Error(solError.message || 'Không thể cập nhật đáp án.');
    }
  }

  return updated;
}

export async function deleteQuestion(questionId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('questions').delete().eq('id', questionId);
  if (error) throw new Error(error.message);
}

// ---- Favorites & Bookmarks ----

export interface UserQuestionFlags {
  favoriteIds: string[];
  bookmarkIds: string[];
}

export async function listUserQuestionFlags(userId: string): Promise<UserQuestionFlags> {
  if (!isSupabaseConfigured || !userId) {
    return { favoriteIds: [], bookmarkIds: [] };
  }

  const [favRes, bmRes] = await Promise.all([
    supabase.from('question_favorites').select('question_id').eq('user_id', userId),
    supabase.from('question_bookmarks').select('question_id').eq('user_id', userId),
  ]);

  if (favRes.error) throw new Error(favRes.error.message);
  if (bmRes.error) throw new Error(bmRes.error.message);

  return {
    favoriteIds: (favRes.data ?? []).map((r) => r.question_id),
    bookmarkIds: (bmRes.data ?? []).map((r) => r.question_id),
  };
}

export async function toggleQuestionFavorite(
  userId: string,
  questionId: string,
  isCurrentlyFavorite: boolean
): Promise<boolean> {
  requireConfigured();
  if (isCurrentlyFavorite) {
    const { error } = await supabase
      .from('question_favorites')
      .delete()
      .eq('user_id', userId)
      .eq('question_id', questionId);
    if (error) throw new Error(error.message);
    return false;
  }

  const { error } = await supabase
    .from('question_favorites')
    .upsert({ user_id: userId, question_id: questionId }, { onConflict: 'user_id,question_id' });
  if (error) throw new Error(error.message);
  return true;
}

export async function toggleQuestionBookmark(
  userId: string,
  questionId: string,
  isCurrentlyBookmarked: boolean
): Promise<boolean> {
  requireConfigured();
  if (isCurrentlyBookmarked) {
    const { error } = await supabase
      .from('question_bookmarks')
      .delete()
      .eq('user_id', userId)
      .eq('question_id', questionId);
    if (error) throw new Error(error.message);
    return false;
  }

  const { error } = await supabase
    .from('question_bookmarks')
    .upsert({ user_id: userId, question_id: questionId }, { onConflict: 'user_id,question_id' });
  if (error) throw new Error(error.message);
  return true;
}

// ---- Error Reports ----

export async function reportQuestionError(params: {
  questionId: string;
  reporterId: string;
  reason: string;
}): Promise<QuestionErrorReport> {
  requireConfigured();
  const { data, error } = await supabase
    .from('question_error_reports')
    .insert({
      question_id: params.questionId,
      reporter_id: params.reporterId,
      reason: params.reason.trim(),
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể gửi báo lỗi câu hỏi.');
  }
  return data;
}

export async function listQuestionErrorReports(
  status?: ErrorReportStatus | 'all'
): Promise<QuestionErrorReport[]> {
  if (!isSupabaseConfigured) return [];
  let query = supabase
    .from('question_error_reports')
    .select('*')
    .order('created_at', { ascending: false });

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function updateErrorReportStatus(
  reportId: string,
  status: ErrorReportStatus,
  adminNote?: string | null
): Promise<QuestionErrorReport> {
  requireConfigured();
  const { data, error } = await supabase
    .from('question_error_reports')
    .update({
      status,
      admin_note: adminNote?.trim() || null,
    })
    .eq('id', reportId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật trạng thái báo lỗi.');
  }
  return data;
}
