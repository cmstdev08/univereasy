import { isSupabaseConfigured, supabase } from './supabase';
import type { GlossaryTerm, TableInsert, TableUpdate } from '@/types/domain';

function requireConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase chưa được cấu hình biến môi trường.');
  }
}

export interface GlossaryFilter {
  subjectId?: string;
  chapterId?: string;
  search?: string;
}

export async function listGlossaryTerms(
  filters: GlossaryFilter = {}
): Promise<GlossaryTerm[]> {
  if (!isSupabaseConfigured) return [];

  let query = supabase
    .from('glossary_terms')
    .select('*')
    .order('term', { ascending: true });

  if (filters.subjectId) {
    query = query.eq('subject_id', filters.subjectId);
  }
  if (filters.chapterId) {
    query = query.eq('chapter_id', filters.chapterId);
  }
  if (filters.search?.trim()) {
    const q = filters.search.trim();
    query = query.or(
      `term.ilike.%${q}%,english_term.ilike.%${q}%,definition.ilike.%${q}%`
    );
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createGlossaryTerm(
  payload: TableInsert<'glossary_terms'>
): Promise<GlossaryTerm> {
  requireConfigured();
  const { data, error } = await supabase
    .from('glossary_terms')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể thêm thuật ngữ mới.');
  }
  return data;
}

export async function createGlossaryTermsBatch(
  items: TableInsert<'glossary_terms'>[]
): Promise<GlossaryTerm[]> {
  requireConfigured();
  if (items.length === 0) return [];
  const { data, error } = await supabase
    .from('glossary_terms')
    .insert(items)
    .select('*');

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function updateGlossaryTerm(
  termId: string,
  payload: TableUpdate<'glossary_terms'>
): Promise<GlossaryTerm> {
  requireConfigured();
  const { data, error } = await supabase
    .from('glossary_terms')
    .update(payload)
    .eq('id', termId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật thuật ngữ.');
  }
  return data;
}

export async function deleteGlossaryTerm(termId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('glossary_terms').delete().eq('id', termId);
  if (error) throw new Error(error.message);
}
