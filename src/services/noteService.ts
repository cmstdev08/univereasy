import { isSupabaseConfigured, supabase } from './supabase';
import {
  buildNoteAttachmentPath,
  deleteStorageObject,
  uploadValidatedFile,
} from './storageService';
import type { PersonalNote, TableInsert, TableUpdate } from '@/types/domain';

function requireConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase chưa được cấu hình biến môi trường.');
  }
}

export interface PersonalNoteFilter {
  subjectId?: string;
  chapterId?: string;
  onlyImportant?: boolean;
  onlyWrongQuestions?: boolean;
  search?: string;
}

export async function listPersonalNotes(
  userId: string,
  filters: PersonalNoteFilter = {}
): Promise<PersonalNote[]> {
  if (!isSupabaseConfigured || !userId) return [];

  let query = supabase
    .from('personal_notes')
    .select('*')
    .eq('user_id', userId)
    .order('is_important', { ascending: false })
    .order('updated_at', { ascending: false });

  if (filters.subjectId) {
    query = query.eq('subject_id', filters.subjectId);
  }
  if (filters.chapterId) {
    query = query.eq('chapter_id', filters.chapterId);
  }
  if (filters.onlyImportant) {
    query = query.eq('is_important', true);
  }
  if (filters.onlyWrongQuestions) {
    query = query.eq('is_wrong_question_note', true);
  }
  if (filters.search?.trim()) {
    const q = filters.search.trim();
    query = query.or(`title.ilike.%${q}%,content_markdown.ilike.%${q}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getPersonalNoteById(noteId: string): Promise<PersonalNote | null> {
  if (!isSupabaseConfigured || !noteId) return null;

  const { data, error } = await supabase
    .from('personal_notes')
    .select('*')
    .eq('id', noteId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function createPersonalNote(
  payload: TableInsert<'personal_notes'>
): Promise<PersonalNote> {
  requireConfigured();
  const { data, error } = await supabase
    .from('personal_notes')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo ghi chú mới.');
  }
  return data;
}

export async function updatePersonalNote(
  noteId: string,
  payload: TableUpdate<'personal_notes'>
): Promise<PersonalNote> {
  requireConfigured();
  const { data, error } = await supabase
    .from('personal_notes')
    .update(payload)
    .eq('id', noteId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật ghi chú.');
  }
  return data;
}

export async function deletePersonalNote(
  note: Pick<PersonalNote, 'id' | 'attachment_paths'>
): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('personal_notes').delete().eq('id', note.id);
  if (error) throw new Error(error.message);

  for (const path of note.attachment_paths ?? []) {
    await deleteStorageObject('study-materials', path).catch(() => undefined);
  }
}

export async function uploadNoteAttachment(
  userId: string,
  file: File
): Promise<string> {
  const path = buildNoteAttachmentPath(userId, file.name);
  const res = await uploadValidatedFile({
    file,
    category: 'note_attachment',
    bucket: 'study-materials',
    path,
  });
  return res.path;
}

export async function createWrongQuestionNote(params: {
  userId: string;
  subjectId?: string | null;
  chapterId?: string | null;
  questionId: string;
  questionStem: string;
  userAnswerSummary?: string;
  correctAnswerSummary?: string;
  explanation?: string;
  extraNote?: string;
}): Promise<PersonalNote> {
  const title = `Câu hỏi cần ôn: ${params.questionStem.slice(0, 72)}${params.questionStem.length > 72 ? '...' : ''}`;
  const sections = [
    `### Nội dung câu hỏi\n${params.questionStem}`,
    params.userAnswerSummary ? `**Câu trả lời đã chọn:** ${params.userAnswerSummary}` : '',
    params.correctAnswerSummary ? `**Đáp án đúng:** ${params.correctAnswerSummary}` : '',
    params.explanation ? `### Giải thích\n${params.explanation}` : '',
    params.extraNote?.trim() ? `### Ghi chú tự rút ra\n${params.extraNote.trim()}` : '',
  ].filter(Boolean);

  return createPersonalNote({
    user_id: params.userId,
    subject_id: params.subjectId ?? null,
    chapter_id: params.chapterId ?? null,
    linked_question_id: params.questionId,
    title,
    content_markdown: sections.join('\n\n'),
    is_important: true,
    is_wrong_question_note: true,
  });
}
