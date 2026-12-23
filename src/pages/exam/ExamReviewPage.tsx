import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  BookmarkPlus,
  CheckCircle2,
  Lock,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  formatCorrectAnswerSummary,
  QuestionRenderer,
} from '@/components/exam';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  LoadingSpinner,
  MarkdownRenderer,
} from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { useAiAssistant } from '@/hooks/useAi';
import { useAttemptReview } from '@/hooks/useExams';
import { useNoteMutations } from '@/hooks/useNotes';
import type { AiExplainQuestionResult } from '@/services/aiService';
import { formatDateTimeVi, formatScore } from '@/utils/formatters';
import type { QuestionOption, SelectedAnswerPayload } from '@/types/domain';

function formatSelectedSummary(
  selected: SelectedAnswerPayload | null,
  textAnswer: string | null
): string {
  if (textAnswer && textAnswer.trim()) return textAnswer.trim();
  if (!selected) return 'Chưa trả lời';
  if (Array.isArray(selected.values) && selected.values.length > 0) {
    return selected.values.join(', ');
  }
  if (selected.value !== undefined) {
    if (typeof selected.value === 'boolean') return selected.value ? 'Đúng' : 'Sai';
    return String(selected.value);
  }
  return 'Chưa trả lời';
}

export function ExamReviewPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const { data: review, isLoading, isError, refetch } = useAttemptReview(attemptId);
  const { createFromWrongQuestion } = useNoteMutations();
  const { explainQuestion } = useAiAssistant();

  const [aiExplanations, setAiExplanations] = useState<
    Record<string, AiExplainQuestionResult>
  >({});
  const [explainingId, setExplainingId] = useState<string | null>(null);

  if (isLoading) {
    return <LoadingSpinner fullPage label="Đang tải kết quả bài làm..." />;
  }

  if (isError || !review) {
    return (
      <ErrorState
        message="Không thể tải chi tiết bài làm."
        onRetry={() => void refetch()}
      />
    );
  }

  const { attempt, exam, answers_visible, items } = review;

  const handleSaveToNotes = async (idx: number) => {
    const item = items[idx];
    if (!item) return;
    try {
      await createFromWrongQuestion.mutateAsync({
        subjectId: exam.subject_id,
        questionId: item.question.id,
        questionStem: item.question.stem,
        userAnswerSummary: formatSelectedSummary(
          (item.answer?.selected_answer as SelectedAnswerPayload | null) ?? null,
          item.answer?.text_answer ?? null
        ),
        correctAnswerSummary: formatCorrectAnswerSummary(item.correct_answer),
        explanation: item.explanation ?? undefined,
      });
      showToast({
        title: 'Đã lưu vào Sổ tay lỗi sai',
        description: 'Bạn có thể xem lại ghi chú này trong mục Sổ tay cá nhân.',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Không thể lưu vào sổ tay',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleAiExplain = async (idx: number) => {
    const item = items[idx];
    if (!item) return;
    setExplainingId(item.question.id);
    try {
      const res = await explainQuestion.mutateAsync({
        questionId: item.question.id,
        stem: item.question.stem,
        options: item.question.options as QuestionOption[],
        userAnswer: formatSelectedSummary(
          (item.answer?.selected_answer as SelectedAnswerPayload | null) ?? null,
          item.answer?.text_answer ?? null
        ),
      });
      setAiExplanations((prev) => ({
        ...prev,
        [item.question.id]: res,
      }));
    } catch (err) {
      showToast({
        title: 'Không thể gọi Trợ lý AI',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại sau.',
        variant: 'error',
      });
    } finally {
      setExplainingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="outline"
          size="sm"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          onClick={() => navigate('/exams')}
        >
          Về Trung tâm ôn thi
        </Button>
      </div>

      {/* Summary Header */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">{exam.exam_area.toUpperCase()}</Badge>
              <Badge variant={attempt.passed ? 'success' : 'danger'}>
                {attempt.passed ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Đạt yêu cầu
                  </>
                ) : (
                  <>
                    <XCircle className="h-3.5 w-3.5" /> Chưa đạt
                  </>
                )}
              </Badge>
            </div>
            <h1 className="mt-2 text-xl font-bold text-[var(--text-primary)]">
              {exam.title}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Nộp bài lúc: {formatDateTimeVi(attempt.submitted_at)}
            </p>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-muted)]/50 px-5 py-3">
            <Award className="h-8 w-8 text-[var(--color-primary)]" />
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Điểm chính thức</p>
              <p className="font-mono text-2xl font-bold text-[var(--color-primary)]">
                {formatScore(attempt.score, attempt.max_score)}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Đúng {attempt.correct_count} / {attempt.total_questions} câu
              </p>
            </div>
          </div>
        </div>

        {!answers_visible && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Đề thi đang cấu hình chỉ hiển thị đáp án và lời giải sau thời điểm đóng đề (
              {formatDateTimeVi(exam.close_at)}).
            </span>
          </div>
        )}
      </Card>

      {/* Per-Question Review */}
      <div className="space-y-4">
        {items.map((item, idx) => {
          const aiExplain = aiExplanations[item.question.id];
          return (
            <Card key={item.question.id} className="space-y-4">
              <QuestionRenderer
                question={item.question}
                questionIndex={idx}
                selectedAnswer={
                  (item.answer?.selected_answer as SelectedAnswerPayload | null) ?? null
                }
                textAnswer={item.answer?.text_answer ?? null}
                readOnly
                shuffleOptions={exam.shuffle_options}
                shuffleSeed={attempt.id}
                feedback={
                  answers_visible
                    ? {
                        is_correct: item.answer?.is_correct ?? null,
                        correct_answer: item.correct_answer,
                        explanation: item.explanation,
                        knowledge_points: item.knowledge_points,
                      }
                    : null
                }
              />

              {answers_visible && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-default)] pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<BookmarkPlus className="h-4 w-4" />}
                    loading={createFromWrongQuestion.isPending}
                    onClick={() => void handleSaveToNotes(idx)}
                  >
                    Lưu vào sổ tay lỗi sai
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Sparkles className="h-4 w-4" />}
                    loading={explainingId === item.question.id}
                    onClick={() => void handleAiExplain(idx)}
                  >
                    Giải thích với AI
                  </Button>
                </div>
              )}

              {aiExplain && (
                <div className="rounded-xl border border-[var(--color-primary)]/30 bg-[var(--color-primary-light)]/35 p-4 space-y-2 text-sm">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--color-primary)]">
                    <Sparkles className="h-4 w-4" />
                    <span>Trợ lý AI giải thích</span>
                  </div>
                  <MarkdownRenderer content={aiExplain.explanation} />
                  {aiExplain.keyConcept && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      <strong>Khái niệm cốt lõi:</strong> {aiExplain.keyConcept}
                    </p>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
