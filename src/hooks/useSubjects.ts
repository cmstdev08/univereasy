import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createChapter,
  createSubject,
  deleteChapter,
  deleteSubject,
  getChapterById,
  getSubjectById,
  getSubjectStatsSummary,
  listChaptersBySubject,
  listSubjects,
  reorderChapters,
  reorderSubjects,
  updateChapter,
  updateSubject,
  type SubjectListFilters,
} from '@/services/subjectService';
import type { TableInsert, TableUpdate } from '@/types/domain';

export const subjectKeys = {
  all: ['subjects'] as const,
  list: (filters: SubjectListFilters) => ['subjects', 'list', filters] as const,
  detail: (subjectId: string) => ['subjects', 'detail', subjectId] as const,
  stats: (subjectId: string) => ['subjects', 'stats', subjectId] as const,
  chapters: (subjectId: string) => ['subjects', 'chapters', subjectId] as const,
  chapter: (chapterId: string) => ['subjects', 'chapter', chapterId] as const,
};

export function useSubjects(filters: SubjectListFilters = {}) {
  return useQuery({
    queryKey: subjectKeys.list(filters),
    queryFn: () => listSubjects(filters),
  });
}

export function useSubject(subjectId: string | undefined) {
  return useQuery({
    queryKey: subjectKeys.detail(subjectId ?? ''),
    queryFn: () => getSubjectById(subjectId!),
    enabled: Boolean(subjectId),
  });
}

export function useSubjectStats(subjectId: string | undefined) {
  return useQuery({
    queryKey: subjectKeys.stats(subjectId ?? ''),
    queryFn: () => getSubjectStatsSummary(subjectId!),
    enabled: Boolean(subjectId),
  });
}

export function useChapters(subjectId: string | undefined) {
  return useQuery({
    queryKey: subjectKeys.chapters(subjectId ?? ''),
    queryFn: () => listChaptersBySubject(subjectId!),
    enabled: Boolean(subjectId),
  });
}

export function useChapter(chapterId: string | undefined) {
  return useQuery({
    queryKey: subjectKeys.chapter(chapterId ?? ''),
    queryFn: () => getChapterById(chapterId!),
    enabled: Boolean(chapterId),
  });
}

export function useSubjectMutations() {
  const qc = useQueryClient();

  const create = useMutation({
    mutationFn: (payload: TableInsert<'subjects'>) => createSubject(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: subjectKeys.all });
    },
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TableUpdate<'subjects'> }) =>
      updateSubject(id, payload),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: subjectKeys.all });
      void qc.invalidateQueries({ queryKey: subjectKeys.detail(updated.id) });
    },
  });

  const remove = useMutation({
    mutationFn: (subjectId: string) => deleteSubject(subjectId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: subjectKeys.all });
    },
  });

  const reorder = useMutation({
    mutationFn: (orderedIds: string[]) => reorderSubjects(orderedIds),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: subjectKeys.all });
    },
  });

  return { create, update, remove, reorder };
}

export function useChapterMutations(subjectId?: string) {
  const qc = useQueryClient();

  const invalidate = (targetSubjectId?: string) => {
    const sid = targetSubjectId ?? subjectId;
    if (sid) {
      void qc.invalidateQueries({ queryKey: subjectKeys.chapters(sid) });
      void qc.invalidateQueries({ queryKey: subjectKeys.stats(sid) });
    } else {
      void qc.invalidateQueries({ queryKey: subjectKeys.all });
    }
  };

  const create = useMutation({
    mutationFn: (payload: TableInsert<'chapters'>) => createChapter(payload),
    onSuccess: (created) => invalidate(created.subject_id),
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TableUpdate<'chapters'> }) =>
      updateChapter(id, payload),
    onSuccess: (updated) => {
      invalidate(updated.subject_id);
      void qc.invalidateQueries({ queryKey: subjectKeys.chapter(updated.id) });
    },
  });

  const remove = useMutation({
    mutationFn: (chapterId: string) => deleteChapter(chapterId),
    onSuccess: () => invalidate(),
  });

  const reorder = useMutation({
    mutationFn: (orderedIds: string[]) => reorderChapters(orderedIds),
    onSuccess: () => invalidate(),
  });

  return { create, update, remove, reorder };
}
