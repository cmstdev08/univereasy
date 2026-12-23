import { isSupabaseConfigured, supabase } from './supabase';
import {
  buildDocumentStoragePath,
  deleteStorageObject,
  downloadStorageBlob,
  getSignedUrl,
  uploadValidatedFile,
} from './storageService';
import { parseStudyDocumentFile } from './documentParser';
import type { DocumentFileExt, Json } from '@/types/database';
import type {
  DocumentBookmark,
  DocumentChunk,
  DocumentNote,
  StudyDocument,
  TableUpdate,
} from '@/types/domain';

function requireConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase chưa được cấu hình biến môi trường.');
  }
}

export interface DocumentFilter {
  subjectId?: string;
  chapterId?: string;
  fileExt?: DocumentFileExt | 'all';
  search?: string;
}

export interface UploadStudyDocumentInput {
  file: File;
  subjectId: string;
  chapterId?: string | null;
  uploadedBy: string;
  title: string;
  description?: string | null;
  isPublic?: boolean;
}

export async function listStudyDocuments(
  filters: DocumentFilter = {}
): Promise<StudyDocument[]> {
  if (!isSupabaseConfigured) return [];

  let query = supabase
    .from('study_documents')
    .select('*')
    .order('created_at', { ascending: false });

  if (filters.subjectId) {
    query = query.eq('subject_id', filters.subjectId);
  }
  if (filters.chapterId) {
    query = query.eq('chapter_id', filters.chapterId);
  }
  if (filters.fileExt && filters.fileExt !== 'all') {
    query = query.eq('file_ext', filters.fileExt);
  }
  if (filters.search?.trim()) {
    const q = filters.search.trim();
    query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%,file_name.ilike.%${q}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getStudyDocumentById(documentId: string): Promise<StudyDocument | null> {
  if (!isSupabaseConfigured || !documentId) return null;

  const { data, error } = await supabase
    .from('study_documents')
    .select('*')
    .eq('id', documentId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function uploadStudyDocument(
  input: UploadStudyDocumentInput
): Promise<StudyDocument> {
  requireConfigured();

  const storagePath = buildDocumentStoragePath(input.uploadedBy, input.file.name);
  const { validation } = await uploadValidatedFile({
    file: input.file,
    category: 'document',
    bucket: 'study-materials',
    path: storagePath,
  });

  let extractedText: string | null = null;
  let extractedChunks: DocumentChunk[] = [];
  try {
    const parsed = await parseStudyDocumentFile(input.file);
    extractedText = parsed.extractedText || null;
    extractedChunks = parsed.chunks;
  } catch {
    // Allow document upload to succeed even if client-side text extraction yields empty
    extractedText = null;
    extractedChunks = [];
  }

  const { data, error } = await supabase
    .from('study_documents')
    .insert({
      subject_id: input.subjectId,
      chapter_id: input.chapterId ?? null,
      uploaded_by: input.uploadedBy,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      file_name: input.file.name,
      file_ext: validation.ext as DocumentFileExt,
      mime_type: validation.mime,
      file_size_bytes: validation.sizeBytes,
      storage_path: storagePath,
      extracted_text: extractedText,
      extracted_chunks: extractedChunks as unknown as Json,
      is_public: input.isPublic ?? true,
    })
    .select('*')
    .single();

  if (error || !data) {
    await deleteStorageObject('study-materials', storagePath).catch(() => undefined);
    throw new Error(error?.message || 'Không thể lưu thông tin tài liệu.');
  }

  return data;
}

export async function updateStudyDocument(
  documentId: string,
  payload: TableUpdate<'study_documents'>
): Promise<StudyDocument> {
  requireConfigured();
  const { data, error } = await supabase
    .from('study_documents')
    .update(payload)
    .eq('id', documentId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật tài liệu.');
  }
  return data;
}

export async function deleteStudyDocument(doc: Pick<StudyDocument, 'id' | 'storage_path'>): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('study_documents').delete().eq('id', doc.id);
  if (error) throw new Error(error.message);
  await deleteStorageObject('study-materials', doc.storage_path).catch(() => undefined);
}

export async function getDocumentDownloadUrl(doc: StudyDocument): Promise<string> {
  const url = await getSignedUrl('study-materials', doc.storage_path, 3600);
  // Best-effort download counter increment (RLS allows owner/admin; ignore if student)
  void supabase
    .from('study_documents')
    .update({ download_count: doc.download_count + 1 })
    .eq('id', doc.id);
  return url;
}

export async function reExtractDocumentChunks(doc: StudyDocument): Promise<StudyDocument> {
  requireConfigured();
  const blob = await downloadStorageBlob('study-materials', doc.storage_path);
  const file = new File([blob], doc.file_name, { type: doc.mime_type });
  const parsed = await parseStudyDocumentFile(file);

  return updateStudyDocument(doc.id, {
    extracted_text: parsed.extractedText || null,
    extracted_chunks: parsed.chunks as unknown as Json,
  });
}

// ---- Document Bookmarks ----

export async function listDocumentBookmarks(
  userId: string,
  documentId: string
): Promise<DocumentBookmark[]> {
  if (!isSupabaseConfigured || !userId || !documentId) return [];

  const { data, error } = await supabase
    .from('document_bookmarks')
    .select('*')
    .eq('user_id', userId)
    .eq('document_id', documentId)
    .order('page_number', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function upsertDocumentBookmark(params: {
  userId: string;
  documentId: string;
  pageNumber: number;
  label?: string | null;
}): Promise<DocumentBookmark> {
  requireConfigured();
  const { data, error } = await supabase
    .from('document_bookmarks')
    .upsert(
      {
        user_id: params.userId,
        document_id: params.documentId,
        page_number: params.pageNumber,
        label: params.label?.trim() || `Trang ${params.pageNumber}`,
      },
      { onConflict: 'user_id,document_id,page_number' }
    )
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể lưu dấu trang tài liệu.');
  }
  return data;
}

export async function deleteDocumentBookmark(bookmarkId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('document_bookmarks').delete().eq('id', bookmarkId);
  if (error) throw new Error(error.message);
}

// ---- Document Notes ----

export async function listDocumentNotes(
  userId: string,
  documentId: string
): Promise<DocumentNote[]> {
  if (!isSupabaseConfigured || !userId || !documentId) return [];

  const { data, error } = await supabase
    .from('document_notes')
    .select('*')
    .eq('user_id', userId)
    .eq('document_id', documentId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createDocumentNote(params: {
  userId: string;
  documentId: string;
  pageNumber?: number | null;
  content: string;
}): Promise<DocumentNote> {
  requireConfigured();
  const { data, error } = await supabase
    .from('document_notes')
    .insert({
      user_id: params.userId,
      document_id: params.documentId,
      page_number: params.pageNumber ?? null,
      content: params.content.trim(),
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể lưu ghi chú tài liệu.');
  }
  return data;
}

export async function updateDocumentNote(
  noteId: string,
  payload: TableUpdate<'document_notes'>
): Promise<DocumentNote> {
  requireConfigured();
  const { data, error } = await supabase
    .from('document_notes')
    .update(payload)
    .eq('id', noteId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật ghi chú tài liệu.');
  }
  return data;
}

export async function deleteDocumentNote(noteId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('document_notes').delete().eq('id', noteId);
  if (error) throw new Error(error.message);
}
