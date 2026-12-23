import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import {
  createPersonalNote,
  createWrongQuestionNote,
  deletePersonalNote,
  getPersonalNoteById,
  listPersonalNotes,
  updatePersonalNote,
  uploadNoteAttachment,
  type PersonalNoteFilter,
} from '@/services/noteService';
import type { PersonalNote, TableInsert, TableUpdate } from '@/types/domain';

export const noteKeys = {
  all: ['notes'] as const,
  list: (userId: string, filters: PersonalNoteFilter) =>
    ['notes', 'list', userId, filters] as const,
  detail: (noteId: string) => ['notes', 'detail', noteId] as const,
};

export function usePersonalNotes(filters: PersonalNoteFilter = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: noteKeys.list(user?.id ?? '', filters),
    queryFn: () => listPersonalNotes(user!.id, filters),
    enabled: Boolean(user?.id),
  });
}

export function usePersonalNote(noteId: string | undefined) {
  return useQuery({
    queryKey: noteKeys.detail(noteId ?? ''),
    queryFn: () => getPersonalNoteById(noteId!),
    enabled: Boolean(noteId),
  });
}

export function useNoteMutations() {
  const qc = useQueryClient();
  const { user } = useAuth();

  const create = useMutation({
    mutationFn: (payload: Omit<TableInsert<'personal_notes'>, 'user_id'>) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return createPersonalNote({ ...payload, user_id: user.id });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noteKeys.all });
    },
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TableUpdate<'personal_notes'> }) =>
      updatePersonalNote(id, payload),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: noteKeys.all });
      void qc.invalidateQueries({ queryKey: noteKeys.detail(updated.id) });
    },
  });

  const remove = useMutation({
    mutationFn: (note: Pick<PersonalNote, 'id' | 'attachment_paths'>) =>
      deletePersonalNote(note),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noteKeys.all });
    },
  });

  const uploadAttachment = useMutation({
    mutationFn: (file: File) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return uploadNoteAttachment(user.id, file);
    },
  });

  const createFromWrongQuestion = useMutation({
    mutationFn: (params: {
      subjectId?: string | null;
      chapterId?: string | null;
      questionId: string;
      questionStem: string;
      userAnswerSummary?: string;
      correctAnswerSummary?: string;
      explanation?: string;
      extraNote?: string;
    }) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return createWrongQuestionNote({ userId: user.id, ...params });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noteKeys.all });
    },
  });

  return {
    create,
    update,
    remove,
    uploadAttachment,
    createFromWrongQuestion,
  };
}
