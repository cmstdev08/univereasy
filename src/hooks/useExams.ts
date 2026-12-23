import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import {
  autosaveExamAnswer,
  createExam,
  deleteExam,
  getAttemptReview,
  getExamById,
  getExamPaper,
  listExamQuestions,
  listExams,
  listUserExamAttempts,
  replaceExamQuestions,
  revealPracticeAnswer,
  startExamAttempt,
  submitExamAttempt,
  updateExam,
  type ExamListFilters,
  type SubmitExamAnswerInput,
} from '@/services/examService';
import type {
  ExamMode,
  SelectedAnswerPayload,
  TableInsert,
  TableUpdate,
} from '@/types/domain';

export const examKeys = {
  all: ['exams'] as const,
  list: (filters: ExamListFilters) => ['exams', 'list', filters] as const,
  detail: (examId: string) => ['exams', 'detail', examId] as const,
  questions: (examId: string) => ['exams', 'questions', examId] as const,
  paper: (attemptId: string) => ['exams', 'paper', attemptId] as const,
  review: (attemptId: string) => ['exams', 'review', attemptId] as const,
  attempts: (userId: string, examId?: string) =>
    ['exams', 'attempts', userId, examId ?? 'all'] as const,
};

export function useExams(filters: ExamListFilters = {}) {
  return useQuery({
    queryKey: examKeys.list(filters),
    queryFn: () => listExams(filters),
  });
}

export function useExam(examId: string | undefined) {
  return useQuery({
    queryKey: examKeys.detail(examId ?? ''),
    queryFn: () => getExamById(examId!),
    enabled: Boolean(examId),
  });
}

export function useExamQuestions(examId: string | undefined) {
  return useQuery({
    queryKey: examKeys.questions(examId ?? ''),
    queryFn: () => listExamQuestions(examId!),
    enabled: Boolean(examId),
  });
}

export function useExamPaper(attemptId: string | undefined) {
  return useQuery({
    queryKey: examKeys.paper(attemptId ?? ''),
    queryFn: () => getExamPaper(attemptId!),
    enabled: Boolean(attemptId),
    staleTime: 0,
  });
}

export function useAttemptReview(attemptId: string | undefined) {
  return useQuery({
    queryKey: examKeys.review(attemptId ?? ''),
    queryFn: () => getAttemptReview(attemptId!),
    enabled: Boolean(attemptId),
  });
}

export function useUserExamAttempts(examId?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: examKeys.attempts(user?.id ?? '', examId),
    queryFn: () => listUserExamAttempts(user!.id, examId),
    enabled: Boolean(user?.id),
  });
}

export function useExamMutations() {
  const qc = useQueryClient();
  const { user } = useAuth();

  const create = useMutation({
    mutationFn: (payload: TableInsert<'exams'>) =>
      createExam({
        ...payload,
        created_by: payload.created_by ?? user?.id ?? null,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: examKeys.all });
    },
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TableUpdate<'exams'> }) =>
      updateExam(id, payload),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: examKeys.all });
      void qc.invalidateQueries({ queryKey: examKeys.detail(updated.id) });
    },
  });

  const remove = useMutation({
    mutationFn: (examId: string) => deleteExam(examId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: examKeys.all });
    },
  });

  const setQuestions = useMutation({
    mutationFn: (params: {
      examId: string;
      items: Array<{ questionId: string; points?: number }>;
    }) => replaceExamQuestions(params.examId, params.items),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: examKeys.questions(vars.examId) });
    },
  });

  const startAttempt = useMutation({
    mutationFn: (params: { examId: string; mode?: ExamMode }) =>
      startExamAttempt(params.examId, params.mode),
    onSuccess: () => {
      if (user) {
        void qc.invalidateQueries({ queryKey: examKeys.attempts(user.id) });
      }
    },
  });

  const autosaveAnswer = useMutation({
    mutationFn: (params: {
      attemptId: string;
      questionId: string;
      selectedAnswer?: SelectedAnswerPayload | null;
      textAnswer?: string | null;
      isFlagged?: boolean;
    }) => autosaveExamAnswer(params),
  });

  const revealPractice = useMutation({
    mutationFn: (params: {
      attemptId: string;
      questionId: string;
      selectedAnswer?: SelectedAnswerPayload | null;
      textAnswer?: string | null;
    }) => revealPracticeAnswer(params),
  });

  const submitAttempt = useMutation({
    mutationFn: (params: {
      attemptId: string;
      answers?: SubmitExamAnswerInput[];
      forceSubmit?: boolean;
    }) => submitExamAttempt(params),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: examKeys.paper(vars.attemptId) });
      void qc.invalidateQueries({ queryKey: examKeys.review(vars.attemptId) });
      if (user) {
        void qc.invalidateQueries({ queryKey: examKeys.attempts(user.id) });
      }
    },
  });

  return {
    create,
    update,
    remove,
    setQuestions,
    startAttempt,
    autosaveAnswer,
    revealPractice,
    submitAttempt,
  };
}
