import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  LayoutGrid,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { QuestionRenderer, type QuestionFeedbackData } from '@/components/exam';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  LoadingSpinner,
} from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { useExamMutations, useExamPaper } from '@/hooks/useExams';
import { ExamServiceError } from '@/services/examService';
import { formatCountdown } from '@/utils/formatters';
import type { SelectedAnswerPayload } from '@/types/domain';

interface LocalAnswerEntry {
  selectedAnswer: SelectedAnswerPayload | null;
  textAnswer: string | null;
  isFlagged: boolean;
}

export function ExamTakePage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const { data: paper, isLoading, isError, refetch } = useExamPaper(attemptId);
  const { autosaveAnswer, revealPractice, submitAttempt } = useExamMutations();

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answersMap, setAnswersMap] = useState<Record<string, LocalAnswerEntry>>({});
  const [practiceFeedbackMap, setPracticeFeedbackMap] = useState<
    Record<string, QuestionFeedbackData>
  >({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [expiredBlocked, setExpiredBlocked] = useState(false);

  const hydratedRef = useRef(false);
  const autoSubmittedRef = useRef(false);

  // Hydrate saved answers once
  useEffect(() => {
    if (!paper || hydratedRef.current) return;
    hydratedRef.current = true;

    const initial: Record<string, LocalAnswerEntry> = {};
    for (const ans of paper.answers) {
      initial[ans.question_id] = {
        selectedAnswer: (ans.selected_answer as SelectedAnswerPayload | null) ?? null,
        textAnswer: ans.text_answer ?? null,
        isFlagged: Boolean(ans.is_flagged),
      };
    }
    setAnswersMap(initial);

    if (paper.attempt.status !== 'in_progress') {
      navigate(`/exams/${paper.attempt.id}/review`, { replace: true });
    }
  }, [navigate, paper]);

  const handleSubmitExam = useCallback(
    async (forceSubmit = false) => {
      if (!paper || !attemptId) return;
      const payloadAnswers = paper.questions.map((q) => {
        const entry = answersMap[q.id];
        return {
          questionId: q.id,
          selectedAnswer: entry?.selectedAnswer ?? null,
          textAnswer: entry?.textAnswer ?? null,
          isFlagged: entry?.isFlagged ?? false,
        };
      });

      try {
        const res = await submitAttempt.mutateAsync({
          attemptId,
          answers: payloadAnswers,
          forceSubmit,
        });
        showToast({
          title: res.autoSubmitted ? 'Đã hết giờ — hệ thống đã tự nộp bài' : 'Đã nộp bài thành công',
          description:
            typeof res.score === 'number'
              ? `Điểm số: ${res.score.toFixed(2)} / ${res.max_score}`
              : undefined,
          variant: 'success',
        });
        navigate(`/exams/${attemptId}/review`, { replace: true });
      } catch (err) {
        if (err instanceof ExamServiceError && err.code === 'EXAM_EXPIRED') {
          setExpiredBlocked(true);
        }
        showToast({
          title: 'Không thể nộp bài',
          description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
          variant: 'error',
        });
      }
    },
    [answersMap, attemptId, navigate, paper, showToast, submitAttempt]
  );

  // Server-synced countdown & auto-submit
  useEffect(() => {
    if (!paper || paper.attempt.mode !== 'exam' || !paper.attempt.expires_at) {
      return;
    }

    const expiresMs = new Date(paper.attempt.expires_at).getTime();
    const tick = () => {
      const current = Date.now();
      setNowMs(current);
      if (current >= expiresMs && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        if (paper.exam.auto_submit_on_timeout) {
          void handleSubmitExam(true);
        } else {
          setExpiredBlocked(true);
        }
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [handleSubmitExam, paper]);

  const questions = paper?.questions ?? [];
  const currentQuestion = questions[currentIdx];

  const answeredCount = useMemo(() => {
    return questions.filter((q) => {
      const entry = answersMap[q.id];
      if (!entry) return false;
      if (entry.textAnswer && entry.textAnswer.trim().length > 0) return true;
      if (entry.selectedAnswer?.value !== undefined) return true;
      if (entry.selectedAnswer?.values && entry.selectedAnswer.values.length > 0) return true;
      return false;
    }).length;
  }, [answersMap, questions]);

  const handleAnswerChange = (
    questionId: string,
    next: { selectedAnswer: SelectedAnswerPayload | null; textAnswer: string | null }
  ) => {
    if (!attemptId) return;
    const prevFlag = answersMap[questionId]?.isFlagged ?? false;
    setAnswersMap((prev) => ({
      ...prev,
      [questionId]: {
        selectedAnswer: next.selectedAnswer,
        textAnswer: next.textAnswer,
        isFlagged: prevFlag,
      },
    }));

    void autosaveAnswer.mutateAsync({
      attemptId,
      questionId,
      selectedAnswer: next.selectedAnswer,
      textAnswer: next.textAnswer,
      isFlagged: prevFlag,
    });
  };

  const handleToggleFlag = (questionId: string) => {
    if (!attemptId) return;
    const prevEntry = answersMap[questionId] ?? {
      selectedAnswer: null,
      textAnswer: null,
      isFlagged: false,
    };
    const nextFlag = !prevEntry.isFlagged;
    setAnswersMap((prev) => ({
      ...prev,
      [questionId]: { ...prevEntry, isFlagged: nextFlag },
    }));

    void autosaveAnswer.mutateAsync({
      attemptId,
      questionId,
      selectedAnswer: prevEntry.selectedAnswer,
      textAnswer: prevEntry.textAnswer,
      isFlagged: nextFlag,
    });
  };

  const handleRevealPractice = async () => {
    if (!attemptId || !currentQuestion) return;
    const entry = answersMap[currentQuestion.id];
    try {
      const res = await revealPractice.mutateAsync({
        attemptId,
        questionId: currentQuestion.id,
        selectedAnswer: entry?.selectedAnswer ?? null,
        textAnswer: entry?.textAnswer ?? null,
      });
      setPracticeFeedbackMap((prev) => ({
        ...prev,
        [currentQuestion.id]: {
          is_correct: res.is_correct,
          correct_answer: res.correct_answer,
          explanation: res.explanation,
          knowledge_points: res.knowledge_points,
        },
      }));
    } catch (err) {
      showToast({
        title: 'Không thể kiểm tra đáp án',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  if (isLoading) {
    return <LoadingSpinner fullPage label="Đang tải đề thi..." />;
  }

  if (isError || !paper) {
    return (
      <ErrorState
        message="Không tìm thấy lượt làm bài hoặc bạn không có quyền truy cập."
        onRetry={() => void refetch()}
      />
    );
  }

  if (expiredBlocked) {
    return (
      <Card className="mx-auto max-w-lg text-center space-y-4 py-10">
        <Clock className="mx-auto h-10 w-10 text-[var(--color-danger)]" />
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Đã hết thời gian làm bài
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Kỳ thi này không bật chế độ tự động nộp bài khi quá giờ.
        </p>
        <Button onClick={() => navigate('/exams')}>Quay lại Trung tâm ôn thi</Button>
      </Card>
    );
  }

  const remainingMs =
    paper.attempt.mode === 'exam' && paper.attempt.expires_at
      ? Math.max(0, new Date(paper.attempt.expires_at).getTime() - nowMs)
      : null;
  const isTimeCritical = remainingMs !== null && remainingMs <= 5 * 60 * 1000;

  const navigatorGrid = (
    <div className="grid grid-cols-5 gap-2">
      {questions.map((q, idx) => {
        const entry = answersMap[q.id];
        const hasAnswer = Boolean(
          entry &&
            ((entry.textAnswer && entry.textAnswer.trim()) ||
              entry.selectedAnswer?.value !== undefined ||
              (entry.selectedAnswer?.values && entry.selectedAnswer.values.length > 0))
        );
        const flagged = Boolean(entry?.isFlagged);
        const isCurrent = idx === currentIdx;

        return (
          <button
            key={q.id}
            type="button"
            onClick={() => {
              setCurrentIdx(idx);
              setMobileNavOpen(false);
            }}
            className={`relative flex h-9 items-center justify-center rounded-lg border text-xs font-semibold transition-colors ${
              isCurrent
                ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                : hasAnswer
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
            }`}
          >
            {idx + 1}
            {flagged && (
              <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500" />
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Top Sticky Exam Bar */}
      <Card padding="sm" className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-base font-bold text-[var(--text-primary)]">
              {paper.exam.title}
            </h1>
            <Badge variant={paper.attempt.mode === 'practice' ? 'info' : 'primary'}>
              {paper.attempt.mode === 'practice' ? 'Chế độ Luyện tập' : 'Chế độ Thi'}
            </Badge>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Đã trả lời {answeredCount} / {questions.length} câu
            {autosaveAnswer.isPending ? ' • Đang lưu...' : ' • Đã tự động lưu'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {remainingMs !== null && (
            <div
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-sm font-bold ${
                isTimeCritical
                  ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300'
                  : 'border-[var(--border-default)] bg-[var(--bg-muted)] text-[var(--text-primary)]'
              }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatCountdown(remainingMs)}</span>
            </div>
          )}

          <Button
            size="sm"
            variant="outline"
            className="lg:hidden"
            leftIcon={<LayoutGrid className="h-4 w-4" />}
            onClick={() => setMobileNavOpen(true)}
          >
            Danh sách ({questions.length})
          </Button>

          <Button
            size="sm"
            leftIcon={<Send className="h-4 w-4" />}
            onClick={() => setConfirmOpen(true)}
            loading={submitAttempt.isPending}
          >
            Nộp bài
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main Question Area */}
        <div className="lg:col-span-8 space-y-4">
          {currentQuestion && (
            <Card className="space-y-5">
              <QuestionRenderer
                question={currentQuestion}
                questionIndex={currentIdx}
                selectedAnswer={answersMap[currentQuestion.id]?.selectedAnswer ?? null}
                textAnswer={answersMap[currentQuestion.id]?.textAnswer ?? null}
                isFlagged={answersMap[currentQuestion.id]?.isFlagged ?? false}
                onChangeAnswer={(next) => handleAnswerChange(currentQuestion.id, next)}
                onToggleFlag={() => handleToggleFlag(currentQuestion.id)}
                shuffleOptions={paper.exam.shuffle_options}
                shuffleSeed={paper.attempt.id}
                feedback={practiceFeedbackMap[currentQuestion.id] ?? null}
              />

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] pt-4">
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentIdx === 0}
                    leftIcon={<ChevronLeft className="h-4 w-4" />}
                    onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  >
                    Câu trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentIdx >= questions.length - 1}
                    rightIcon={<ChevronRight className="h-4 w-4" />}
                    onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  >
                    Câu tiếp
                  </Button>
                </div>

                {paper.attempt.mode === 'practice' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Sparkles className="h-4 w-4" />}
                    loading={revealPractice.isPending}
                    onClick={() => void handleRevealPractice()}
                  >
                    Kiểm tra đáp án
                  </Button>
                )}
              </div>
            </Card>
          )}
        </div>

        {/* Desktop Navigator Sidebar */}
        <div className="hidden lg:block lg:col-span-4">
          <Card className="sticky top-24 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Bảng câu hỏi
              </h2>
              <span className="text-xs text-[var(--text-secondary)]">
                {answeredCount}/{questions.length}
              </span>
            </div>
            {navigatorGrid}
            <div className="flex flex-wrap gap-3 pt-2 text-xs text-[var(--text-secondary)] border-t border-[var(--border-default)]">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Đã trả lời
              </span>
              <span className="inline-flex items-center gap-1">
                <Flag className="h-3.5 w-3.5 text-amber-500" /> Đánh dấu
              </span>
            </div>
          </Card>
        </div>
      </div>

      {/* Mobile Navigator Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/50 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl bg-[var(--bg-surface)] p-5 space-y-4 max-h-[75vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Chọn câu hỏi ({answeredCount}/{questions.length})
              </h3>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-1 text-[var(--text-secondary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {navigatorGrid}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => handleSubmitExam(false)}
        variant="primary"
        title="Xác nhận nộp bài?"
        description={`Bạn đã trả lời ${answeredCount} / ${questions.length} câu hỏi. Sau khi nộp, hệ thống sẽ chấm điểm chính thức trên máy chủ.`}
        confirmLabel="Nộp bài ngay"
        loading={submitAttempt.isPending}
      />
    </div>
  );
}
