import { useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  FileQuestion,
  GitBranch,
  Layers,
  Lightbulb,
  Sparkles,
} from 'lucide-react';
import { Badge, Button, Card, Input, MarkdownRenderer, MathRenderer, Select } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useAiAssistant, useFlashcardMutations, useGlossaryMutations } from '@/hooks';
import {
  AiServiceError,
  type AiExplainQuestionResult,
  type AiExtractGlossaryResult,
  type AiGenerateFlashcardsResult,
  type AiGenerateMindmapResult,
  type AiGenerateQuestionsResult,
  type AiStudySuggestionsResult,
  type AiSummarizeChapterResult,
} from '@/services/aiService';
import type { AiAction, QuestionOption } from '@/types/domain';
import { MindmapViewer } from './MindmapViewer';

export interface AiAssistantPanelProps {
  subjectId?: string;
  chapterId?: string;
  chapterTitle?: string;
  chapterContent?: string;
  questionContext?: {
    id: string;
    stem: string;
    options?: QuestionOption[];
    userAnswer?: string;
  };
  defaultAction?: Exclude<AiAction, 'chat_document'>;
  className?: string;
}

export function AiAssistantPanel({
  subjectId,
  chapterId,
  chapterTitle,
  chapterContent,
  questionContext,
  defaultAction,
  className = '',
}: AiAssistantPanelProps) {
  const { profile, user } = useAuth();
  const { showToast } = useToast();
  const ai = useAiAssistant();
  const flashcardMut = useFlashcardMutations();
  const glossaryMut = useGlossaryMutations();

  const isStaff = profile?.role === 'teacher' || profile?.role === 'admin';

  const initialAction: Exclude<AiAction, 'chat_document'> =
    defaultAction ??
    (questionContext
      ? 'explain_question'
      : chapterId || chapterContent
        ? 'summarize_chapter'
        : 'study_suggestions');

  const [activeAction, setActiveAction] =
    useState<Exclude<AiAction, 'chat_document'>>(initialAction);
  const [topicInput, setTopicInput] = useState(chapterTitle ?? '');
  const [questionCount, setQuestionCount] = useState(5);
  const [difficulty, setDifficulty] = useState<'mixed' | 'easy' | 'medium' | 'hard'>('mixed');
  const [errorInfo, setErrorInfo] = useState<{ code: string; message: string } | null>(null);

  const [summaryResult, setSummaryResult] = useState<AiSummarizeChapterResult | null>(null);
  const [mindmapResult, setMindmapResult] = useState<AiGenerateMindmapResult | null>(null);
  const [flashcardsResult, setFlashcardsResult] = useState<AiGenerateFlashcardsResult | null>(
    null
  );
  const [glossaryResult, setGlossaryResult] = useState<AiExtractGlossaryResult | null>(null);
  const [explainResult, setExplainResult] = useState<AiExplainQuestionResult | null>(null);
  const [suggestionsResult, setSuggestionsResult] = useState<AiStudySuggestionsResult | null>(
    null
  );
  const [generatedQuestionsResult, setGeneratedQuestionsResult] =
    useState<AiGenerateQuestionsResult | null>(null);

  const isPending =
    ai.summarizeChapter.isPending ||
    ai.generateMindmap.isPending ||
    ai.generateFlashcards.isPending ||
    ai.extractGlossary.isPending ||
    ai.explainQuestion.isPending ||
    ai.studySuggestions.isPending ||
    ai.generateQuestions.isPending;

  const availableActions: Array<{
    id: Exclude<AiAction, 'chat_document'>;
    label: string;
    icon: typeof Sparkles;
  }> = [
    ...(questionContext
      ? [{ id: 'explain_question' as const, label: 'Giải thích câu hỏi', icon: Lightbulb }]
      : []),
    { id: 'summarize_chapter', label: 'Tóm tắt chương', icon: Sparkles },
    { id: 'generate_mindmap', label: 'Sơ đồ tư duy', icon: GitBranch },
    { id: 'generate_flashcards', label: 'Tạo Flashcard', icon: Layers },
    { id: 'extract_glossary', label: 'Trích xuất thuật ngữ', icon: BookMarked },
    { id: 'study_suggestions', label: 'Gợi ý học tập', icon: Lightbulb },
    ...(isStaff && subjectId
      ? [{ id: 'generate_questions' as const, label: 'Tạo câu hỏi (Chờ duyệt)', icon: FileQuestion }]
      : []),
  ];

  const handleRun = async () => {
    setErrorInfo(null);
    try {
      switch (activeAction) {
        case 'explain_question': {
          const res = await ai.explainQuestion.mutateAsync({
            questionId: questionContext?.id,
            stem: questionContext?.stem,
            options: questionContext?.options,
            userAnswer: questionContext?.userAnswer,
          });
          setExplainResult(res);
          break;
        }
        case 'summarize_chapter': {
          const res = await ai.summarizeChapter.mutateAsync({
            chapterId,
            title: topicInput || chapterTitle,
            content: chapterContent,
          });
          setSummaryResult(res);
          break;
        }
        case 'generate_mindmap': {
          const res = await ai.generateMindmap.mutateAsync({
            chapterId,
            topic: topicInput || chapterTitle,
            content: chapterContent,
          });
          setMindmapResult(res);
          break;
        }
        case 'generate_flashcards': {
          const res = await ai.generateFlashcards.mutateAsync({
            subjectId,
            chapterId,
            topic: topicInput || chapterTitle,
            content: chapterContent,
            count: 6,
          });
          setFlashcardsResult(res);
          break;
        }
        case 'extract_glossary': {
          const res = await ai.extractGlossary.mutateAsync({
            subjectId,
            chapterId,
            topic: topicInput || chapterTitle,
            content: chapterContent,
          });
          setGlossaryResult(res);
          break;
        }
        case 'study_suggestions': {
          const res = await ai.studySuggestions.mutateAsync(subjectId);
          setSuggestionsResult(res);
          break;
        }
        case 'generate_questions': {
          if (!subjectId || !isStaff) return;
          const res = await ai.generateQuestions.mutateAsync({
            subjectId,
            chapterId: chapterId ?? null,
            topic: topicInput || chapterTitle || undefined,
            count: questionCount,
            difficulty,
          });
          setGeneratedQuestionsResult(res);
          showToast({
            title: `Đã tạo ${res.createdCount} câu hỏi chờ duyệt`,
            description: 'Câu hỏi được lưu ở trạng thái pending_ai để kiểm duyệt trước khi sử dụng.',
            variant: 'success',
          });
          break;
        }
      }
    } catch (err) {
      if (err instanceof AiServiceError) {
        setErrorInfo({ code: err.code, message: err.message });
      } else {
        setErrorInfo({
          code: 'AI_ERROR',
          message: err instanceof Error ? err.message : 'Không thể xử lý yêu cầu AI.',
        });
      }
    }
  };

  const handleSaveFlashcards = async () => {
    if (!flashcardsResult?.cards.length || !subjectId || !user) return;
    try {
      await flashcardMut.createBatch.mutateAsync(
        flashcardsResult.cards.map((c) => ({
          subject_id: subjectId,
          chapter_id: chapterId ?? null,
          user_id: user.id,
          front_text: c.front_text,
          back_text: c.back_text,
          hint: c.hint ?? null,
          formula_latex: c.formula_latex ?? null,
          is_public: false,
        }))
      );
      showToast({
        title: 'Đã lưu bộ Flashcard cá nhân',
        description: `Đã thêm ${flashcardsResult.cards.length} thẻ vào bộ thẻ của bạn.`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Không thể lưu Flashcard',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleSaveGlossary = async () => {
    if (!glossaryResult?.terms.length || !subjectId || !isStaff || !user) return;
    try {
      await glossaryMut.createBatch.mutateAsync(
        glossaryResult.terms.map((t) => ({
          subject_id: subjectId,
          chapter_id: chapterId ?? null,
          term: t.term,
          english_term: t.english_term ?? null,
          definition: t.definition,
          formula_latex: t.formula_latex ?? null,
          example: t.example ?? null,
          created_by: user.id,
        }))
      );
      showToast({
        title: 'Đã lưu thuật ngữ vào Từ điển',
        description: `Đã thêm ${glossaryResult.terms.length} thuật ngữ mới.`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Không thể lưu thuật ngữ',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  return (
    <Card className={`space-y-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-primary-light)] text-[var(--color-primary)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Trợ lý AI học tập ECON STUDY
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Hỗ trợ tóm tắt, sơ đồ tư duy, flashcard, thuật ngữ &amp; gợi ý ôn thi
            </p>
          </div>
        </div>
        <Badge variant="primary">Edge Function Bảo mật</Badge>
      </div>

      {/* Action Selector */}
      <div className="flex flex-wrap gap-1.5">
        {availableActions.map((act) => {
          const Icon = act.icon;
          const active = activeAction === act.id;
          return (
            <button
              key={act.id}
              type="button"
              onClick={() => {
                setActiveAction(act.id);
                setErrorInfo(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {act.label}
            </button>
          );
        })}
      </div>

      {/* Optional parameters */}
      {activeAction !== 'explain_question' && activeAction !== 'study_suggestions' && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className={activeAction === 'generate_questions' ? 'sm:col-span-1' : 'sm:col-span-3'}>
            <Input
              label="Chủ đề / Trọng tâm"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder="Ví dụ: Chức năng hoạch định và ma trận SWOT"
            />
          </div>

          {activeAction === 'generate_questions' && (
            <>
              <Select
                label="Số lượng câu hỏi"
                value={String(questionCount)}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                options={[
                  { value: '3', label: '3 câu hỏi' },
                  { value: '5', label: '5 câu hỏi' },
                  { value: '10', label: '10 câu hỏi' },
                ]}
              />
              <Select
                label="Độ khó"
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as 'mixed' | 'easy' | 'medium' | 'hard')
                }
                options={[
                  { value: 'mixed', label: 'Tổng hợp' },
                  { value: 'easy', label: 'Dễ' },
                  { value: 'medium', label: 'Trung bình' },
                  { value: 'hard', label: 'Khó' },
                ]}
              />
            </>
          )}
        </div>
      )}

      <div className="flex justify-end">
        <Button
          onClick={() => void handleRun()}
          loading={isPending}
          leftIcon={<Sparkles className="h-4 w-4" />}
        >
          Thực hiện phân tích AI
        </Button>
      </div>

      {/* Error State (503 AI_NOT_CONFIGURED, 429, etc.) */}
      {errorInfo && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">
              {errorInfo.code === 'AI_NOT_CONFIGURED'
                ? 'Trợ lý AI chưa được cấu hình khóa API'
                : errorInfo.code === 'RATE_LIMIT_EXCEEDED'
                  ? 'Đã đạt giới hạn tần suất yêu cầu AI'
                  : 'Không thể hoàn tất yêu cầu AI'}
            </p>
            <p className="mt-0.5 text-xs opacity-90">{errorInfo.message}</p>
          </div>
        </div>
      )}

      {/* Action Outputs */}
      {activeAction === 'explain_question' && explainResult && (
        <div className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/40 p-4">
          <div className="flex items-center gap-2">
            <Badge variant="primary">Khái niệm trọng tâm: {explainResult.keyConcept}</Badge>
          </div>
          <MarkdownRenderer content={explainResult.explanation} />
          {explainResult.relatedFormula && (
            <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-3">
              <p className="mb-1 text-xs font-medium text-[var(--text-secondary)]">
                Công thức liên quan:
              </p>
              <MathRenderer formula={explainResult.relatedFormula} displayMode />
            </div>
          )}
        </div>
      )}

      {activeAction === 'summarize_chapter' && summaryResult && (
        <div className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/40 p-4">
          <MarkdownRenderer content={summaryResult.summaryMarkdown} />
          {summaryResult.keyTakeaways.length > 0 && (
            <div className="border-t border-[var(--border-default)] pt-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                Điểm cốt lõi cần nhớ
              </p>
              <ul className="space-y-1.5">
                {summaryResult.keyTakeaways.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-sm text-[var(--text-primary)]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {activeAction === 'generate_mindmap' && mindmapResult && (
        <MindmapViewer root={mindmapResult.root} />
      )}

      {activeAction === 'generate_flashcards' && flashcardsResult && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              AI đề xuất {flashcardsResult.cards.length} thẻ ghi nhớ:
            </p>
            {subjectId && user && (
              <Button
                size="sm"
                variant="secondary"
                loading={flashcardMut.createBatch.isPending}
                onClick={() => void handleSaveFlashcards()}
              >
                Lưu vào bộ Flashcard cá nhân
              </Button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {flashcardsResult.cards.map((card, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/35 p-3.5 space-y-1.5"
              >
                <p className="text-xs font-semibold text-[var(--color-primary)]">Mặt trước</p>
                <p className="text-sm font-medium text-[var(--text-primary)]">{card.front_text}</p>
                <p className="pt-1 text-xs font-semibold text-[var(--text-secondary)]">Mặt sau</p>
                <p className="text-xs text-[var(--text-primary)]">{card.back_text}</p>
                {card.formula_latex && <MathRenderer formula={card.formula_latex} />}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeAction === 'extract_glossary' && glossaryResult && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Trích xuất được {glossaryResult.terms.length} thuật ngữ:
            </p>
            {isStaff && subjectId && (
              <Button
                size="sm"
                variant="secondary"
                loading={glossaryMut.createBatch.isPending}
                onClick={() => void handleSaveGlossary()}
              >
                Lưu vào Từ điển môn học
              </Button>
            )}
          </div>
          <div className="space-y-2">
            {glossaryResult.terms.map((t, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/35 p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">{t.term}</span>
                  {t.english_term && <Badge variant="neutral">{t.english_term}</Badge>}
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{t.definition}</p>
                {t.formula_latex && (
                  <div className="mt-1.5">
                    <MathRenderer formula={t.formula_latex} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeAction === 'study_suggestions' && suggestionsResult && (
        <div className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/35 p-4">
          <p className="text-sm text-[var(--text-primary)]">{suggestionsResult.focusSummary}</p>
          <div className="space-y-2">
            {suggestionsResult.recommendations.map((rec, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{rec.title}</p>
                  <Badge
                    variant={
                      rec.priority === 'high'
                        ? 'danger'
                        : rec.priority === 'medium'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {rec.priority === 'high'
                      ? 'Ưu tiên cao'
                      : rec.priority === 'medium'
                        ? 'Trung bình'
                        : 'Bổ sung'}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{rec.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeAction === 'generate_questions' && generatedQuestionsResult && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          <p className="font-semibold">
            Đã tạo {generatedQuestionsResult.createdCount} câu hỏi ở trạng thái chờ duyệt (pending_ai).
          </p>
          <p className="mt-1 text-xs">
            Quản trị viên hoặc giảng viên có thể kiểm duyệt và phê duyệt trong Ngân hàng câu hỏi / Trang Quản trị trước khi đưa vào đề thi chính thức.
          </p>
        </div>
      )}
    </Card>
  );
}
