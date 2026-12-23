import { useMemo } from 'react';
import { CheckCircle2, Flag, HelpCircle, ImageOff, XCircle } from 'lucide-react';
import { Badge, Input, MarkdownRenderer, MathRenderer, Textarea } from '@/components/ui';
import { useSignedUrl } from '@/hooks/useSignedUrl';
import type {
  CorrectAnswerPayload,
  QuestionDifficulty,
  QuestionOption,
  QuestionType,
  SelectedAnswerPayload,
} from '@/types/domain';

export interface RenderableQuestion {
  id: string;
  question_type: QuestionType;
  difficulty?: QuestionDifficulty;
  stem: string;
  options: QuestionOption[];
  media_path: string | null;
  formula_latex: string | null;
  case_context: string | null;
  points?: number;
}

export interface QuestionFeedbackData {
  is_correct: boolean | null;
  correct_answer?: CorrectAnswerPayload | null;
  explanation?: string | null;
  knowledge_points?: string[];
}

export interface QuestionRendererProps {
  question: RenderableQuestion;
  questionIndex?: number;
  selectedAnswer?: SelectedAnswerPayload | null;
  textAnswer?: string | null;
  isFlagged?: boolean;
  onChangeAnswer?: (next: {
    selectedAnswer: SelectedAnswerPayload | null;
    textAnswer: string | null;
  }) => void;
  onToggleFlag?: () => void;
  shuffleOptions?: boolean;
  shuffleSeed?: string;
  readOnly?: boolean;
  feedback?: QuestionFeedbackData | null;
}

const TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: 'Trắc nghiệm 1 đáp án',
  multiple_choice: 'Trắc nghiệm nhiều đáp án',
  true_false: 'Đúng / Sai',
  fill_blank: 'Điền khuyết',
  essay: 'Tự luận',
  case_study: 'Tình huống',
  image_based: 'Câu hỏi hình ảnh',
  formula_based: 'Công thức / Tính toán',
};

const DIFFICULTY_META: Record<QuestionDifficulty, { label: string; variant: 'success' | 'warning' | 'danger' }> = {
  easy: { label: 'Dễ', variant: 'success' },
  medium: { label: 'Trung bình', variant: 'warning' },
  hard: { label: 'Khó', variant: 'danger' },
};

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicShuffle<T>(items: T[], seed: string): T[] {
  if (items.length <= 1) return items;
  const copy = [...items];
  let state = hashSeed(seed) || 1;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function extractCorrectKeys(correctAnswer: CorrectAnswerPayload | null | undefined): Set<string> {
  if (!correctAnswer || typeof correctAnswer !== 'object') return new Set();
  const keys = new Set<string>();
  if ('value' in correctAnswer && correctAnswer.value !== undefined) {
    keys.add(String(correctAnswer.value).trim().toUpperCase());
  }
  if ('values' in correctAnswer && Array.isArray(correctAnswer.values)) {
    for (const v of correctAnswer.values) {
      keys.add(String(v).trim().toUpperCase());
    }
  }
  return keys;
}

export function formatCorrectAnswerSummary(
  correctAnswer: CorrectAnswerPayload | null | undefined
): string {
  if (!correctAnswer || typeof correctAnswer !== 'object') return '—';
  if ('values' in correctAnswer && Array.isArray(correctAnswer.values)) {
    return correctAnswer.values.join(', ');
  }
  if ('value' in correctAnswer && correctAnswer.value !== undefined) {
    if (typeof correctAnswer.value === 'boolean') {
      return correctAnswer.value ? 'Đúng' : 'Sai';
    }
    if (correctAnswer.value === 'true') return 'Đúng';
    if (correctAnswer.value === 'false') return 'Sai';
    return String(correctAnswer.value);
  }
  if ('accepted' in correctAnswer && Array.isArray(correctAnswer.accepted)) {
    return correctAnswer.accepted.join(' | ');
  }
  if ('rubric' in correctAnswer) {
    return correctAnswer.rubric || 'Chấm theo rubric';
  }
  return '—';
}

export function QuestionRenderer({
  question,
  questionIndex,
  selectedAnswer,
  textAnswer,
  isFlagged = false,
  onChangeAnswer,
  onToggleFlag,
  shuffleOptions = false,
  shuffleSeed,
  readOnly = false,
  feedback,
}: QuestionRendererProps) {
  const { data: signedMediaUrl, isLoading: loadingMedia, isError: mediaError } = useSignedUrl(
    'study-materials',
    question.media_path
  );

  const orderedOptions = useMemo(() => {
    const raw = Array.isArray(question.options) ? question.options : [];
    if (!shuffleOptions || raw.length <= 1) return raw;
    const seed = shuffleSeed ? `${shuffleSeed}:${question.id}` : question.id;
    return deterministicShuffle(raw, seed);
  }, [question.id, question.options, shuffleOptions, shuffleSeed]);

  const correctKeySet = useMemo(
    () => extractCorrectKeys(feedback?.correct_answer),
    [feedback?.correct_answer]
  );

  const isMultiChoice =
    question.question_type === 'multiple_choice' ||
    (question.question_type === 'image_based' &&
      Array.isArray(selectedAnswer?.values));

  const selectedSingle =
    selectedAnswer?.value !== undefined ? String(selectedAnswer.value).toUpperCase() : '';
  const selectedMulti = useMemo(
    () => new Set((selectedAnswer?.values ?? []).map((v) => String(v).toUpperCase())),
    [selectedAnswer?.values]
  );

  const handleSelectSingle = (canonicalKey: string) => {
    if (readOnly || !onChangeAnswer) return;
    onChangeAnswer({
      selectedAnswer: { value: canonicalKey.toUpperCase() },
      textAnswer: null,
    });
  };

  const handleToggleMulti = (canonicalKey: string) => {
    if (readOnly || !onChangeAnswer) return;
    const keyUpper = canonicalKey.toUpperCase();
    const next = new Set(selectedMulti);
    if (next.has(keyUpper)) {
      next.delete(keyUpper);
    } else {
      next.add(keyUpper);
    }
    onChangeAnswer({
      selectedAnswer: { values: Array.from(next) },
      textAnswer: null,
    });
  };

  const handleSelectBoolean = (boolValue: boolean) => {
    if (readOnly || !onChangeAnswer) return;
    onChangeAnswer({
      selectedAnswer: { value: boolValue },
      textAnswer: null,
    });
  };

  const handleTextChange = (nextText: string) => {
    if (readOnly || !onChangeAnswer) return;
    onChangeAnswer({
      selectedAnswer: null,
      textAnswer: nextText,
    });
  };

  const showOptionsList =
    orderedOptions.length > 0 &&
    ['single_choice', 'multiple_choice', 'image_based', 'case_study'].includes(
      question.question_type
    );

  const diffMeta = question.difficulty ? DIFFICULTY_META[question.difficulty] : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {questionIndex !== undefined && (
            <span className="inline-flex h-7 items-center rounded-lg bg-[var(--color-primary-light)] px-2.5 text-xs font-semibold text-[var(--color-primary)]">
              Câu {questionIndex + 1}
            </span>
          )}
          <Badge variant="neutral">{TYPE_LABELS[question.question_type]}</Badge>
          {diffMeta && <Badge variant={diffMeta.variant}>{diffMeta.label}</Badge>}
          {typeof question.points === 'number' && (
            <span className="text-xs text-[var(--text-secondary)]">
              {question.points} điểm
            </span>
          )}
        </div>

        {onToggleFlag && (
          <button
            type="button"
            onClick={onToggleFlag}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              isFlagged
                ? 'border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            {isFlagged ? 'Đã gắn cờ' : 'Đánh dấu xem lại'}
          </button>
        )}
      </div>

      {question.case_context && (
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/60 p-4">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-primary)]">
            Tình huống nghiên cứu
          </p>
          <MarkdownRenderer content={question.case_context} />
        </div>
      )}

      <div className="text-base font-medium text-[var(--text-primary)] leading-relaxed">
        <MarkdownRenderer content={question.stem} />
      </div>

      {question.formula_latex && (
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/40 px-4 py-3">
          <MathRenderer formula={question.formula_latex} displayMode />
        </div>
      )}

      {question.media_path && (
        <div className="overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/30 p-3">
          {loadingMedia ? (
            <div className="h-44 animate-pulse rounded-lg bg-[var(--bg-muted)]" />
          ) : mediaError || !signedMediaUrl ? (
            <div className="flex h-36 flex-col items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
              <ImageOff className="h-6 w-6" />
              <span>Không thể tải hình ảnh minh họa</span>
            </div>
          ) : (
            <img
              src={signedMediaUrl}
              alt="Hình ảnh câu hỏi"
              className="mx-auto max-h-80 rounded-lg object-contain"
            />
          )}
        </div>
      )}

      {/* Choice options (preserving canonical key while supporting deterministic shuffle) */}
      {showOptionsList && (
        <div className="space-y-2.5" role={isMultiChoice ? 'group' : 'radiogroup'}>
          {orderedOptions.map((opt, idx) => {
            const canonicalKey = opt.key.toUpperCase();
            const visualLetter = String.fromCharCode(65 + idx);
            const isSelected = isMultiChoice
              ? selectedMulti.has(canonicalKey)
              : selectedSingle === canonicalKey;
            const isCorrectOption = feedback ? correctKeySet.has(canonicalKey) : false;

            let borderClass = 'border-[var(--border-default)] hover:border-[var(--color-primary)]/60';
            let bgClass = 'bg-[var(--bg-surface)]';
            if (feedback && isCorrectOption) {
              borderClass = 'border-emerald-500';
              bgClass = 'bg-emerald-50/70 dark:bg-emerald-950/30';
            } else if (feedback && isSelected && !isCorrectOption) {
              borderClass = 'border-red-500';
              bgClass = 'bg-red-50/70 dark:bg-red-950/30';
            } else if (isSelected) {
              borderClass = 'border-[var(--color-primary)]';
              bgClass = 'bg-[var(--color-primary-light)]/50';
            }

            return (
              <button
                key={canonicalKey}
                type="button"
                disabled={readOnly}
                data-canonical-key={canonicalKey}
                onClick={() =>
                  isMultiChoice ? handleToggleMulti(canonicalKey) : handleSelectSingle(canonicalKey)
                }
                className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors disabled:cursor-default ${borderClass} ${bgClass}`}
              >
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-${
                    isMultiChoice ? 'md' : 'full'
                  } border text-xs font-semibold ${
                    isSelected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                      : 'border-[var(--border-default)] text-[var(--text-secondary)]'
                  }`}
                >
                  {shuffleOptions ? visualLetter : canonicalKey}
                </span>
                <div className="min-w-0 flex-1 text-sm text-[var(--text-primary)]">
                  <MarkdownRenderer content={opt.text} />
                </div>
                {feedback && isCorrectOption && (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                )}
                {feedback && isSelected && !isCorrectOption && (
                  <XCircle className="h-5 w-5 shrink-0 text-red-600" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* True / False */}
      {question.question_type === 'true_false' && (
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: 'Đúng', value: true },
            { label: 'Sai', value: false },
          ].map((item) => {
            const isSelected =
              selectedAnswer?.value === item.value ||
              String(selectedAnswer?.value).toLowerCase() === String(item.value);
            const expectedBool =
              feedback?.correct_answer && 'value' in feedback.correct_answer
                ? String(feedback.correct_answer.value).toLowerCase() === 'true' ||
                  String(feedback.correct_answer.value).toLowerCase() === 'đúng'
                : null;
            const isCorrectOption = feedback && expectedBool === item.value;

            return (
              <button
                key={String(item.value)}
                type="button"
                disabled={readOnly}
                onClick={() => handleSelectBoolean(item.value)}
                className={`flex items-center justify-center gap-2 rounded-xl border p-3.5 text-sm font-medium transition-colors ${
                  feedback && isCorrectOption
                    ? 'border-emerald-500 bg-emerald-50/70 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'
                    : isSelected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                      : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Fill blank & Formula based */}
      {(question.question_type === 'fill_blank' ||
        question.question_type === 'formula_based') && (
        <div className="space-y-2.5">
          <Input
            label={
              question.question_type === 'formula_based'
                ? 'Nhập biểu thức hoặc giá trị tính toán'
                : 'Nhập đáp án điền khuyết'
            }
            placeholder={
              question.question_type === 'formula_based'
                ? 'Ví dụ: ROE = LNST / VCSH hoặc 12.5'
                : 'Nhập câu trả lời của bạn...'
            }
            value={textAnswer ?? ''}
            onChange={(e) => handleTextChange(e.target.value)}
            disabled={readOnly}
          />
          {question.question_type === 'formula_based' && textAnswer?.trim() && (
            <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)]/40 px-3 py-2 text-xs">
              <span className="mr-2 text-[var(--text-secondary)]">Xem trước công thức:</span>
              <MathRenderer formula={textAnswer} />
            </div>
          )}
        </div>
      )}

      {/* Essay or text-based Case study */}
      {(question.question_type === 'essay' ||
        (question.question_type === 'case_study' && orderedOptions.length === 0)) && (
        <Textarea
          label={
            question.question_type === 'essay'
              ? 'Bài làm tự luận'
              : 'Phân tích tình huống'
          }
          rows={5}
          placeholder="Trình bày lập luận, từ khóa trọng tâm và kết luận của bạn..."
          value={textAnswer ?? ''}
          onChange={(e) => handleTextChange(e.target.value)}
          disabled={readOnly}
        />
      )}

      {/* Feedback block for practice / review */}
      {feedback && (
        <div
          className={`rounded-xl border p-4 space-y-2.5 ${
            feedback.is_correct === true
              ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/25'
              : feedback.is_correct === false
                ? 'border-red-200 bg-red-50/60 dark:border-red-800 dark:bg-red-950/25'
                : 'border-[var(--border-default)] bg-[var(--bg-muted)]/40'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            {feedback.is_correct === true ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="text-emerald-700 dark:text-emerald-300">Chính xác!</span>
              </>
            ) : feedback.is_correct === false ? (
              <>
                <XCircle className="h-4 w-4 text-red-600" />
                <span className="text-red-700 dark:text-red-300">Chưa chính xác</span>
              </>
            ) : (
              <>
                <HelpCircle className="h-4 w-4 text-[var(--color-primary)]" />
                <span className="text-[var(--text-primary)]">Đáp án tham khảo</span>
              </>
            )}
          </div>

          {feedback.correct_answer && (
            <p className="text-xs text-[var(--text-primary)]">
              <span className="font-semibold">Đáp án đúng: </span>
              {formatCorrectAnswerSummary(feedback.correct_answer)}
            </p>
          )}

          {feedback.explanation && (
            <div className="text-sm text-[var(--text-primary)]">
              <p className="mb-1 text-xs font-semibold text-[var(--text-secondary)]">
                Giải thích chi tiết:
              </p>
              <MarkdownRenderer content={feedback.explanation} />
            </div>
          )}

          {feedback.knowledge_points && feedback.knowledge_points.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-xs text-[var(--text-secondary)]">Kiến thức liên quan:</span>
              {feedback.knowledge_points.map((kp) => (
                <Badge key={kp} variant="primary" size="sm">
                  {kp}
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
