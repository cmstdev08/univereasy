import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import {
  createFlashcard,
  createFlashcardsBatch,
  deleteFlashcard,
  listFlashcardsWithReviews,
  submitFlashcardReview,
  updateFlashcard,
  type FlashcardFilters,
} from '@/services/flashcardService';
import type { FlashcardReview, TableInsert, TableUpdate } from '@/types/domain';

export const flashcardKeys = {
  all: ['flashcards'] as const,
  list: (userId: string | undefined, filters: FlashcardFilters) =>
    ['flashcards', 'list', userId ?? 'anon', filters] as const,
};

export function useFlashcards(filters: FlashcardFilters = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: flashcardKeys.list(user?.id, filters),
    queryFn: () => listFlashcardsWithReviews(user?.id, filters),
  });
}

export function useFlashcardMutations() {
  const qc = useQueryClient();
  const { user } = useAuth();

  const create = useMutation({
    mutationFn: (payload: TableInsert<'flashcards'>) => createFlashcard(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: flashcardKeys.all });
    },
  });

  const createBatch = useMutation({
    mutationFn: (items: TableInsert<'flashcards'>[]) => createFlashcardsBatch(items),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: flashcardKeys.all });
    },
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TableUpdate<'flashcards'> }) =>
      updateFlashcard(id, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: flashcardKeys.all });
    },
  });

  const remove = useMutation({
    mutationFn: (flashcardId: string) => deleteFlashcard(flashcardId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: flashcardKeys.all });
    },
  });

  const review = useMutation({
    mutationFn: (params: {
      flashcardId: string;
      quality: number;
      existingReview?: FlashcardReview | null;
    }) => {
      if (!user) throw new Error('Vui lòng đăng nhập để lưu tiến độ ôn tập.');
      return submitFlashcardReview({ userId: user.id, ...params });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: flashcardKeys.all });
    },
  });

  return { create, createBatch, update, remove, review };
}
