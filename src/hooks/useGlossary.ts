import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createGlossaryTerm,
  createGlossaryTermsBatch,
  deleteGlossaryTerm,
  listGlossaryTerms,
  updateGlossaryTerm,
  type GlossaryFilter,
} from '@/services/glossaryService';
import type { TableInsert, TableUpdate } from '@/types/domain';

export const glossaryKeys = {
  all: ['glossary'] as const,
  list: (filters: GlossaryFilter) => ['glossary', 'list', filters] as const,
};

export function useGlossaryTerms(filters: GlossaryFilter = {}) {
  return useQuery({
    queryKey: glossaryKeys.list(filters),
    queryFn: () => listGlossaryTerms(filters),
  });
}

export function useGlossaryMutations() {
  const qc = useQueryClient();

  const create = useMutation({
    mutationFn: (payload: TableInsert<'glossary_terms'>) => createGlossaryTerm(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: glossaryKeys.all });
    },
  });

  const createBatch = useMutation({
    mutationFn: (items: TableInsert<'glossary_terms'>[]) =>
      createGlossaryTermsBatch(items),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: glossaryKeys.all });
    },
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TableUpdate<'glossary_terms'> }) =>
      updateGlossaryTerm(id, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: glossaryKeys.all });
    },
  });

  const remove = useMutation({
    mutationFn: (termId: string) => deleteGlossaryTerm(termId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: glossaryKeys.all });
    },
  });

  return { create, createBatch, update, remove };
}
