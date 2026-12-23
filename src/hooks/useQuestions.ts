import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import {
  checkQuestionDuplicates,
  createQuestionWithSolution,
  deleteQuestion,
  getQuestionById,
  getQuestionSolutionForStaff,
  getQuestionStudySolution,
  listQuestionErrorReports,
  listQuestions,
  listUserQuestionFlags,
  reportQuestionError,
  toggleQuestionBookmark,
  toggleQuestionFavorite,
  updateErrorReportStatus,
  updateQuestionWithSolution,
  type CreateQuestionWithSolutionInput,
  type QuestionListFilters,
} from '@/services/questionService';
import type { ErrorReportStatus } from '@/types/database';
import type { QuestionOption } from '@/types/domain';

export const questionKeys = {
  all: ['questions'] as const,
  list: (filters: QuestionListFilters) => ['questions', 'list', filters] as const,
  detail: (id: string) => ['questions', 'detail', id] as const,
  staffSolution: (id: string) => ['questions', 'staff-solution', id] as const,
  studySolution: (id: string) => ['questions', 'study-solution', id] as const,
  flags: (userId: string) => ['questions', 'flags', userId] as const,
  errorReports: (status?: ErrorReportStatus | 'all') =>
    ['questions', 'error-reports', status ?? 'all'] as const,
};

export function useQuestions(filters: QuestionListFilters = {}) {
  return useQuery({
    queryKey: questionKeys.list(filters),
    queryFn: () => listQuestions(filters),
  });
}

export function useQuestion(questionId: string | undefined) {
  return useQuery({
    queryKey: questionKeys.detail(questionId ?? ''),
    queryFn: () => getQuestionById(questionId!),
    enabled: Boolean(questionId),
  });
}

export function useStaffQuestionSolution(
  questionId: string | undefined,
  enabled = true
) {
  return useQuery({
    queryKey: questionKeys.staffSolution(questionId ?? ''),
    queryFn: () => getQuestionSolutionForStaff(questionId!),
    enabled: Boolean(questionId) && enabled,
  });
}

export function useStudyQuestionSolution(
  questionId: string | undefined,
  enabled = false
) {
  return useQuery({
    queryKey: questionKeys.studySolution(questionId ?? ''),
    queryFn: () => getQuestionStudySolution(questionId!),
    enabled: Boolean(questionId) && enabled,
    retry: false,
  });
}

export function useUserQuestionFlags() {
  const { user } = useAuth();
  return useQuery({
    queryKey: questionKeys.flags(user?.id ?? ''),
    queryFn: () => listUserQuestionFlags(user!.id),
    enabled: Boolean(user?.id),
  });
}

export function useQuestionErrorReports(status?: ErrorReportStatus | 'all') {
  return useQuery({
    queryKey: questionKeys.errorReports(status),
    queryFn: () => listQuestionErrorReports(status),
  });
}

export function useQuestionMutations() {
  const qc = useQueryClient();
  const { user } = useAuth();

  const create = useMutation({
    mutationFn: (input: CreateQuestionWithSolutionInput) =>
      createQuestionWithSolution({
        ...input,
        createdBy: input.createdBy ?? user?.id ?? null,
        approvedBy: input.approvedBy ?? user?.id ?? null,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: questionKeys.all });
    },
  });

  const update = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: Partial<CreateQuestionWithSolutionInput>;
    }) => updateQuestionWithSolution(id, input),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: questionKeys.all });
      void qc.invalidateQueries({ queryKey: questionKeys.detail(updated.id) });
      void qc.invalidateQueries({ queryKey: questionKeys.staffSolution(updated.id) });
    },
  });

  const remove = useMutation({
    mutationFn: (questionId: string) => deleteQuestion(questionId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: questionKeys.all });
    },
  });

  const checkDuplicates = useMutation({
    mutationFn: (params: {
      subjectId: string;
      stem: string;
      options?: QuestionOption[];
      threshold?: number;
    }) =>
      checkQuestionDuplicates(
        params.subjectId,
        { stem: params.stem, options: params.options },
        params.threshold
      ),
  });

  const toggleFavorite = useMutation({
    mutationFn: (params: { questionId: string; isCurrentlyFavorite: boolean }) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return toggleQuestionFavorite(
        user.id,
        params.questionId,
        params.isCurrentlyFavorite
      );
    },
    onSuccess: () => {
      if (user) {
        void qc.invalidateQueries({ queryKey: questionKeys.flags(user.id) });
      }
    },
  });

  const toggleBookmark = useMutation({
    mutationFn: (params: { questionId: string; isCurrentlyBookmarked: boolean }) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return toggleQuestionBookmark(
        user.id,
        params.questionId,
        params.isCurrentlyBookmarked
      );
    },
    onSuccess: () => {
      if (user) {
        void qc.invalidateQueries({ queryKey: questionKeys.flags(user.id) });
      }
    },
  });

  const reportError = useMutation({
    mutationFn: (params: { questionId: string; reason: string }) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return reportQuestionError({
        questionId: params.questionId,
        reporterId: user.id,
        reason: params.reason,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: questionKeys.errorReports('all') });
    },
  });

  const updateReportStatus = useMutation({
    mutationFn: (params: {
      reportId: string;
      status: ErrorReportStatus;
      adminNote?: string | null;
    }) => updateErrorReportStatus(params.reportId, params.status, params.adminNote),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: questionKeys.errorReports('all') });
    },
  });

  return {
    create,
    update,
    remove,
    checkDuplicates,
    toggleFavorite,
    toggleBookmark,
    reportError,
    updateReportStatus,
  };
}
