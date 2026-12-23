import { isSupabaseConfigured, supabase } from './supabase';
import type { Chapter, Subject, TableInsert, TableUpdate } from '@/types/domain';

function requireConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase chưa được cấu hình biến môi trường.');
  }
}

export interface SubjectListFilters {
  category?: string;
  search?: string;
  includeInactive?: boolean;
}

export interface SubjectStatsSummary {
  subjectId: string;
  chapterCount: number;
  questionCount: number;
  documentCount: number;
  flashcardCount: number;
  glossaryCount: number;
  examCount: number;
}

export async function listSubjects(filters: SubjectListFilters = {}): Promise<Subject[]> {
  if (!isSupabaseConfigured) return [];

  let query = supabase
    .from('subjects')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (!filters.includeInactive) {
    query = query.eq('is_active', true);
  }
  if (filters.category && filters.category !== 'all') {
    query = query.eq('category', filters.category);
  }
  if (filters.search?.trim()) {
    const q = filters.search.trim();
    query = query.or(`name.ilike.%${q}%,code.ilike.%${q}%,category.ilike.%${q}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getSubjectById(subjectId: string): Promise<Subject | null> {
  if (!isSupabaseConfigured || !subjectId) return null;

  const { data, error } = await supabase
    .from('subjects')
    .select('*')
    .eq('id', subjectId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function createSubject(payload: TableInsert<'subjects'>): Promise<Subject> {
  requireConfigured();
  const { data, error } = await supabase
    .from('subjects')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo môn học mới.');
  }
  return data;
}

export async function updateSubject(
  subjectId: string,
  payload: TableUpdate<'subjects'>
): Promise<Subject> {
  requireConfigured();
  const { data, error } = await supabase
    .from('subjects')
    .update(payload)
    .eq('id', subjectId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật môn học.');
  }
  return data;
}

export async function deleteSubject(subjectId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('subjects').delete().eq('id', subjectId);
  if (error) throw new Error(error.message);
}

export async function reorderSubjects(orderedIds: string[]): Promise<void> {
  requireConfigured();
  await Promise.all(
    orderedIds.map(async (id, idx) => {
      const { error } = await supabase
        .from('subjects')
        .update({ sort_order: idx + 1 })
        .eq('id', id);
      if (error) throw new Error(error.message);
    })
  );
}

export async function listChaptersBySubject(subjectId: string): Promise<Chapter[]> {
  if (!isSupabaseConfigured || !subjectId) return [];

  const { data, error } = await supabase
    .from('chapters')
    .select('*')
    .eq('subject_id', subjectId)
    .order('sort_order', { ascending: true })
    .order('chapter_number', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getChapterById(chapterId: string): Promise<Chapter | null> {
  if (!isSupabaseConfigured || !chapterId) return null;

  const { data, error } = await supabase
    .from('chapters')
    .select('*')
    .eq('id', chapterId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function createChapter(payload: TableInsert<'chapters'>): Promise<Chapter> {
  requireConfigured();
  const { data, error } = await supabase
    .from('chapters')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo chương học mới.');
  }
  return data;
}

export async function updateChapter(
  chapterId: string,
  payload: TableUpdate<'chapters'>
): Promise<Chapter> {
  requireConfigured();
  const { data, error } = await supabase
    .from('chapters')
    .update(payload)
    .eq('id', chapterId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật chương học.');
  }
  return data;
}

export async function deleteChapter(chapterId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('chapters').delete().eq('id', chapterId);
  if (error) throw new Error(error.message);
}

export async function reorderChapters(orderedIds: string[]): Promise<void> {
  requireConfigured();
  await Promise.all(
    orderedIds.map(async (id, idx) => {
      const { error } = await supabase
        .from('chapters')
        .update({ sort_order: idx + 1 })
        .eq('id', id);
      if (error) throw new Error(error.message);
    })
  );
}

export async function getSubjectStatsSummary(subjectId: string): Promise<SubjectStatsSummary> {
  if (!isSupabaseConfigured || !subjectId) {
    return {
      subjectId,
      chapterCount: 0,
      questionCount: 0,
      documentCount: 0,
      flashcardCount: 0,
      glossaryCount: 0,
      examCount: 0,
    };
  }

  const [chaptersRes, questionsRes, docsRes, flashcardsRes, glossaryRes, examsRes] =
    await Promise.all([
      supabase
        .from('chapters')
        .select('id', { count: 'exact', head: true })
        .eq('subject_id', subjectId),
      supabase
        .from('questions')
        .select('id', { count: 'exact', head: true })
        .eq('subject_id', subjectId)
        .eq('status', 'approved'),
      supabase
        .from('study_documents')
        .select('id', { count: 'exact', head: true })
        .eq('subject_id', subjectId),
      supabase
        .from('flashcards')
        .select('id', { count: 'exact', head: true })
        .eq('subject_id', subjectId),
      supabase
        .from('glossary_terms')
        .select('id', { count: 'exact', head: true })
        .eq('subject_id', subjectId),
      supabase
        .from('exams')
        .select('id', { count: 'exact', head: true })
        .eq('subject_id', subjectId)
        .eq('is_published', true),
    ]);

  return {
    subjectId,
    chapterCount: chaptersRes.count ?? 0,
    questionCount: questionsRes.count ?? 0,
    documentCount: docsRes.count ?? 0,
    flashcardCount: flashcardsRes.count ?? 0,
    glossaryCount: glossaryRes.count ?? 0,
    examCount: examsRes.count ?? 0,
  };
}
