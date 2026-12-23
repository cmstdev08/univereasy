import { useMemo, useState } from 'react';
import {
  BookOpen,
  Calculator,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Lightbulb,
  Sparkles,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  MarkdownRenderer,
  MathRenderer,
  Skeleton,
  Tabs,
} from '@/components/ui';
import { AiAssistantPanel } from '@/components/ai';
import { useStudyDocuments } from '@/hooks';
import { formatFileSize } from '@/utils/formatters';
import type {
  Chapter,
  ChapterConcept,
  ChapterExample,
  ChapterExercise,
  ChapterFormula,
  StudyDocument,
} from '@/types/domain';

export interface ChapterDetailViewProps {
  chapter: Chapter;
  subjectId: string;
  onOpenDocument?: (doc: StudyDocument) => void;
}

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        return String(obj.text ?? obj.question ?? obj.title ?? obj.label ?? '');
      }
      return '';
    })
    .filter(Boolean);
}

function parseConcepts(raw: unknown): ChapterConcept[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        return {
          term: String(obj.term ?? obj.name ?? ''),
          definition: String(obj.definition ?? obj.description ?? ''),
        };
      }
      return null;
    })
    .filter((c): c is ChapterConcept => Boolean(c && c.term));
}

function parseFormulas(raw: unknown): ChapterFormula[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item): ChapterFormula | null => {
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const desc = obj.description ?? obj.note;
        return {
          name: String(obj.name ?? obj.title ?? 'Công thức'),
          latex: String(obj.latex ?? obj.formula ?? ''),
          ...(desc ? { description: String(desc) } : {}),
        };
      }
      return null;
    })
    .filter((f): f is ChapterFormula => Boolean(f && f.latex));
}

function parseExamples(raw: unknown): ChapterExample[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx) => {
      if (typeof item === 'string') {
        return { title: `Ví dụ ${idx + 1}`, content: item };
      }
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        return {
          title: String(obj.title ?? `Ví dụ ${idx + 1}`),
          content: String(obj.content ?? obj.description ?? ''),
        };
      }
      return null;
    })
    .filter((e): e is ChapterExample => Boolean(e && e.content));
}

function parseExercises(raw: unknown): ChapterExercise[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item): ChapterExercise | null => {
      if (typeof item === 'string') {
        return { question: item };
      }
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        return {
          question: String(obj.question ?? obj.prompt ?? ''),
          ...(obj.hint ? { hint: String(obj.hint) } : {}),
          ...(obj.solution ? { solution: String(obj.solution) } : {}),
        };
      }
      return null;
    })
    .filter((ex): ex is ChapterExercise => Boolean(ex && ex.question));
}

export function ChapterDetailView({
  chapter,
  subjectId,
  onOpenDocument,
}: ChapterDetailViewProps) {
  const [activeTab, setActiveTab] = useState('theory');
  const [revealedSolutions, setRevealedSolutions] = useState<Record<number, boolean>>({});
  const [showAiPanel, setShowAiPanel] = useState(false);

  const { data: docs = [], isLoading: docsLoading } = useStudyDocuments({
    subjectId,
    chapterId: chapter.id,
  });

  const keyPoints = useMemo(() => parseStringArray(chapter.key_points), [chapter.key_points]);
  const concepts = useMemo(() => parseConcepts(chapter.concepts), [chapter.concepts]);
  const formulas = useMemo(() => parseFormulas(chapter.formulas), [chapter.formulas]);
  const examples = useMemo(() => parseExamples(chapter.examples), [chapter.examples]);
  const reviewQuestions = useMemo(
    () => parseStringArray(chapter.review_questions),
    [chapter.review_questions]
  );
  const exercises = useMemo(() => parseExercises(chapter.exercises), [chapter.exercises]);

  const tabItems = [
    { id: 'theory', label: 'Lý thuyết', icon: <BookOpen className="h-3.5 w-3.5" /> },
    {
      id: 'keypoints',
      label: 'Trọng tâm & Khái niệm',
      badge: keyPoints.length + concepts.length,
      icon: <Lightbulb className="h-3.5 w-3.5" />,
    },
    {
      id: 'formulas',
      label: 'Công thức',
      badge: formulas.length,
      icon: <Calculator className="h-3.5 w-3.5" />,
    },
    {
      id: 'practice',
      label: 'Ví dụ & Bài tập',
      badge: examples.length + reviewQuestions.length + exercises.length,
      icon: <HelpCircle className="h-3.5 w-3.5" />,
    },
    {
      id: 'documents',
      label: 'Tài liệu liên quan',
      badge: docs.length,
      icon: <FileText className="h-3.5 w-3.5" />,
    },
  ];

  const aiContentContext = [
    chapter.summary ?? '',
    chapter.theory_markdown ?? '',
    keyPoints.length > 0 ? `Điểm trọng tâm:\n- ${keyPoints.join('\n- ')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  return (
    <div className="space-y-4">
      {/* Chapter Header */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <Badge variant="primary">Chương {chapter.chapter_number}</Badge>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">{chapter.title}</h2>
            {chapter.summary && (
              <p className="text-sm text-[var(--text-secondary)]">{chapter.summary}</p>
            )}
          </div>
          <Button
            variant={showAiPanel ? 'primary' : 'secondary'}
            size="sm"
            leftIcon={<Sparkles className="h-4 w-4" />}
            onClick={() => setShowAiPanel((prev) => !prev)}
          >
            {showAiPanel ? 'Ẩn Trợ lý AI' : 'Học với Trợ lý AI'}
          </Button>
        </div>

        <Tabs
          className="mt-4"
          items={tabItems}
          activeTab={activeTab}
          onChange={setActiveTab}
        />
      </Card>

      {showAiPanel && (
        <AiAssistantPanel
          subjectId={subjectId}
          chapterId={chapter.id}
          chapterTitle={`Chương ${chapter.chapter_number}: ${chapter.title}`}
          chapterContent={aiContentContext}
        />
      )}

      {/* Tab Content */}
      {activeTab === 'theory' && (
        <Card>
          {chapter.theory_markdown ? (
            <MarkdownRenderer content={chapter.theory_markdown} />
          ) : (
            <EmptyState
              title="Chưa có nội dung lý thuyết chi tiết"
              description="Quản trị viên chưa cập nhật giáo trình lý thuyết cho chương này."
            />
          )}
        </Card>
      )}

      {activeTab === 'keypoints' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Kiến thức trọng tâm
            </h3>
            {keyPoints.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                Chưa có danh sách kiến thức trọng tâm.
              </p>
            ) : (
              <ul className="space-y-2">
                {keyPoints.map((pt, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-lg bg-[var(--bg-muted)]/50 p-3 text-sm text-[var(--text-primary)]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Khái niệm cốt lõi
            </h3>
            {concepts.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">Chưa có khái niệm mẫu.</p>
            ) : (
              <div className="space-y-2.5">
                {concepts.map((c, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-[var(--border-default)] p-3"
                  >
                    <p className="text-sm font-semibold text-[var(--color-primary)]">{c.term}</p>
                    <p className="mt-1 text-sm text-[var(--text-primary)]">{c.definition}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === 'formulas' && (
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Công thức &amp; Mô hình cần nhớ
          </h3>
          {formulas.length === 0 ? (
            <EmptyState
              title="Chương này chưa có công thức toán học"
              description="Các chương định lượng hoặc tài chính sẽ hiển thị công thức LaTeX tại đây."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {formulas.map((f, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/35 p-4"
                >
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{f.name}</p>
                  <div className="my-2 rounded-lg bg-[var(--bg-surface)] p-2.5 border border-[var(--border-default)]">
                    <MathRenderer formula={f.latex} displayMode />
                  </div>
                  {f.description && (
                    <p className="text-xs text-[var(--text-secondary)]">{f.description}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {activeTab === 'practice' && (
        <div className="space-y-4">
          {/* Examples */}
          <Card className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Ví dụ minh họa</h3>
            {examples.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">Chưa có ví dụ minh họa.</p>
            ) : (
              <div className="space-y-3">
                {examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/35 p-4"
                  >
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{ex.title}</p>
                    <div className="mt-1.5">
                      <MarkdownRenderer content={ex.content} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Review Questions */}
          <Card className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Câu hỏi ôn tập chương
            </h3>
            {reviewQuestions.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">Chưa có câu hỏi ôn tập.</p>
            ) : (
              <ol className="list-decimal space-y-2 pl-5 text-sm text-[var(--text-primary)]">
                {reviewQuestions.map((q, idx) => (
                  <li key={idx}>{q}</li>
                ))}
              </ol>
            )}
          </Card>

          {/* Exercises */}
          <Card className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Bài tập vận dụng</h3>
            {exercises.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">Chưa có bài tập vận dụng.</p>
            ) : (
              <div className="space-y-3">
                {exercises.map((ex, idx) => {
                  const isOpen = Boolean(revealedSolutions[idx]);
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-[var(--border-default)] p-4 space-y-2"
                    >
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        Bài {idx + 1}: {ex.question}
                      </p>
                      {ex.hint && (
                        <p className="text-xs text-[var(--text-secondary)]">
                          <span className="font-semibold">Gợi ý:</span> {ex.hint}
                        </p>
                      )}
                      {ex.solution && (
                        <div>
                          <Button
                            size="sm"
                            variant="outline"
                            leftIcon={
                              isOpen ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />
                            }
                            onClick={() =>
                              setRevealedSolutions((prev) => ({ ...prev, [idx]: !prev[idx] }))
                            }
                          >
                            {isOpen ? 'Ẩn lời giải' : 'Xem lời giải gợi ý'}
                          </Button>
                          {isOpen && (
                            <div className="mt-2 rounded-lg bg-[var(--bg-muted)]/60 p-3">
                              <MarkdownRenderer content={ex.solution} />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === 'documents' && (
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Tài liệu đính kèm của chương
          </h3>
          {docsLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : docs.length === 0 ? (
            <EmptyState
              title="Chưa có tài liệu cho chương này"
              description="Bạn có thể tải lên slide, PDF hoặc tài liệu ôn tập trong Thư viện tài liệu."
            />
          ) : (
            <div className="divide-y divide-[var(--border-default)] rounded-xl border border-[var(--border-default)]">
              {docs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {doc.title}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {doc.file_ext.toUpperCase()} • {formatFileSize(doc.file_size_bytes)}
                    </p>
                  </div>
                  {onOpenDocument && (
                    <Button size="sm" variant="outline" onClick={() => onOpenDocument(doc)}>
                      Xem tài liệu
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
