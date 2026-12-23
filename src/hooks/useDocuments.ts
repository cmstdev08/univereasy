import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import {
  createDocumentNote,
  deleteDocumentBookmark,
  deleteDocumentNote,
  deleteStudyDocument,
  getDocumentDownloadUrl,
  getStudyDocumentById,
  listDocumentBookmarks,
  listDocumentNotes,
  listStudyDocuments,
  reExtractDocumentChunks,
  updateDocumentNote,
  updateStudyDocument,
  uploadStudyDocument,
  upsertDocumentBookmark,
  type DocumentFilter,
  type UploadStudyDocumentInput,
} from '@/services/documentService';
import type { StudyDocument, TableUpdate } from '@/types/domain';

export const documentKeys = {
  all: ['documents'] as const,
  list: (filters: DocumentFilter) => ['documents', 'list', filters] as const,
  detail: (id: string) => ['documents', 'detail', id] as const,
  bookmarks: (docId: string, userId: string) =>
    ['documents', 'bookmarks', docId, userId] as const,
  notes: (docId: string, userId: string) => ['documents', 'notes', docId, userId] as const,
};

export function useStudyDocuments(filters: DocumentFilter = {}) {
  return useQuery({
    queryKey: documentKeys.list(filters),
    queryFn: () => listStudyDocuments(filters),
  });
}

export function useStudyDocument(documentId: string | undefined) {
  return useQuery({
    queryKey: documentKeys.detail(documentId ?? ''),
    queryFn: () => getStudyDocumentById(documentId!),
    enabled: Boolean(documentId),
  });
}

export function useDocumentBookmarks(documentId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: documentKeys.bookmarks(documentId ?? '', user?.id ?? ''),
    queryFn: () => listDocumentBookmarks(user!.id, documentId!),
    enabled: Boolean(documentId && user?.id),
  });
}

export function useDocumentNotes(documentId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: documentKeys.notes(documentId ?? '', user?.id ?? ''),
    queryFn: () => listDocumentNotes(user!.id, documentId!),
    enabled: Boolean(documentId && user?.id),
  });
}

export function useDocumentMutations() {
  const qc = useQueryClient();
  const { user } = useAuth();

  const upload = useMutation({
    mutationFn: (input: Omit<UploadStudyDocumentInput, 'uploadedBy'>) => {
      if (!user) throw new Error('Vui lòng đăng nhập để tải lên tài liệu.');
      return uploadStudyDocument({ ...input, uploadedBy: user.id });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: documentKeys.all });
    },
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TableUpdate<'study_documents'> }) =>
      updateStudyDocument(id, payload),
    onSuccess: (doc) => {
      void qc.invalidateQueries({ queryKey: documentKeys.all });
      void qc.invalidateQueries({ queryKey: documentKeys.detail(doc.id) });
    },
  });

  const remove = useMutation({
    mutationFn: (doc: Pick<StudyDocument, 'id' | 'storage_path'>) =>
      deleteStudyDocument(doc),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: documentKeys.all });
    },
  });

  const downloadUrl = useMutation({
    mutationFn: (doc: StudyDocument) => getDocumentDownloadUrl(doc),
  });

  const reExtract = useMutation({
    mutationFn: (doc: StudyDocument) => reExtractDocumentChunks(doc),
    onSuccess: (doc) => {
      void qc.invalidateQueries({ queryKey: documentKeys.detail(doc.id) });
      void qc.invalidateQueries({ queryKey: documentKeys.all });
    },
  });

  const saveBookmark = useMutation({
    mutationFn: (params: { documentId: string; pageNumber: number; label?: string | null }) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return upsertDocumentBookmark({ userId: user.id, ...params });
    },
    onSuccess: (_data, vars) => {
      if (user) {
        void qc.invalidateQueries({
          queryKey: documentKeys.bookmarks(vars.documentId, user.id),
        });
      }
    },
  });

  const removeBookmark = useMutation({
    mutationFn: ({ bookmarkId }: { bookmarkId: string; documentId: string }) =>
      deleteDocumentBookmark(bookmarkId),
    onSuccess: (_data, vars) => {
      if (user) {
        void qc.invalidateQueries({
          queryKey: documentKeys.bookmarks(vars.documentId, user.id),
        });
      }
    },
  });

  const addNote = useMutation({
    mutationFn: (params: {
      documentId: string;
      pageNumber?: number | null;
      content: string;
    }) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return createDocumentNote({ userId: user.id, ...params });
    },
    onSuccess: (_data, vars) => {
      if (user) {
        void qc.invalidateQueries({
          queryKey: documentKeys.notes(vars.documentId, user.id),
        });
      }
    },
  });

  const editNote = useMutation({
    mutationFn: (params: {
      noteId: string;
      documentId: string;
      payload: TableUpdate<'document_notes'>;
    }) => updateDocumentNote(params.noteId, params.payload),
    onSuccess: (_data, vars) => {
      if (user) {
        void qc.invalidateQueries({
          queryKey: documentKeys.notes(vars.documentId, user.id),
        });
      }
    },
  });

  const removeNote = useMutation({
    mutationFn: (params: { noteId: string; documentId: string }) =>
      deleteDocumentNote(params.noteId),
    onSuccess: (_data, vars) => {
      if (user) {
        void qc.invalidateQueries({
          queryKey: documentKeys.notes(vars.documentId, user.id),
        });
      }
    },
  });

  return {
    upload,
    update,
    remove,
    downloadUrl,
    reExtract,
    saveBookmark,
    removeBookmark,
    addNote,
    editNote,
    removeNote,
  };
}
