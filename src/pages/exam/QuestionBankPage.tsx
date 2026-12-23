import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  Eye,
  FileSpreadsheet,
  Flag,
  Heart,
  ImageOff,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  formatCorrectAnswerSummary,
  QuestionEditorModal,
  QuestionImportExportModal,
} from '@/components/exam';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  MarkdownRenderer,
  MathRenderer,
  Modal,
  Pagination,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useAiAssistant } from '@/hooks/useAi';
import { useDebounce } from '@/hooks/useDebounce';
import { useSignedUrl } from '@/hooks/useSignedUrl';
import {
  useQuestionMutations,
  useQuestions,
  useUserQuestionFlags,
} from '@/hooks/useQuestions';
import { useChapters, useSubjects } from '@/hooks/useSubjects';
import {
  getQuestionStudySolution,
  type StudySolutionResult,
} from '@/services/questionService';
import type {
  Question,
  QuestionDifficulty,
  QuestionOption,
  QuestionType,
} from '@/types/domain';

function QuestionMediaPreview({ mediaPath, alt }: { mediaPath: string; alt: string }) {
  const { data: signedUrl, isLoading, isError } = useSignedUrl('study-materials', mediaPath);

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/30 p-3">
      {isLoading ? (
        <Skeleton className="h-40 w-full rounded-lg" />
      ) : isError || !signedUrl ? (
        <div className="flex h-32 flex-col items-center justify-center gap-1.5 text-xs text-[var(--text-secondary)]">
          <ImageOff className="h-5 w-5" />
          <span>Không thể tải hình ảnh minh họa</span>
        </div>
      ) : (
        <img
          src={signedUrl}
          alt={alt}
          className="mx-auto max-h-72 rounded-lg object-contain"
        />
      )}
    </div>
  );
}

export function QuestionBankPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const isStaff = profile?.role === 'admin' || profile?.role === 'teacher';

  const [searchParams] = useSearchParams();
  const highlightedQuestionId = searchParams.get('highlight') ?? '';

  const [subjectId, setSubjectId] = useState(searchParams.get('subjectId') ?? '');
  const [chapterId, setChapterId] = useState(searchParams.get('chapterId') ?? '');
  const [questionType, setQuestionType] = useState<QuestionType | 'all'>('all');
  const [difficulty, setDifficulty] = useState<QuestionDifficulty | 'all'>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [sortOrder, setSortOrder] = useState<'newest' | 'difficulty'>('newest');
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search, 300);

  const { data: subjects = [] } = useSubjects();
  const { data: chapters = [] } = useChapters(subjectId || undefined);
  const { data, isLoading, isError, refetch } = useQuestions({
    subjectId: subjectId || undefined,
    chapterId: chapterId || undefined,
    questionType,
    difficulty,
    status: isStaff ? 'all' : 'approved',
    search: debouncedSearch || undefined,
    page,
    pageSize: 15,
  });

  const { data: flags } = useUserQuestionFlags();
  const questionMut = useQuestionMutations();
  const ai = useAiAssistant();

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [importExportOpen, setImportExportOpen] = useState(false);

  // Study solution reveal map
  const [solutionsMap, setSolutionsMap] = useState<Record<string, StudySolutionResult>>({});
  const [loadingSolutionId, setLoadingSolutionId] = useState<string | null>(null);

  // Report error modal
  const [reportTarget, setReportTarget] = useState<Question | null>(null);
  const [reportReason, setReportReason] = useState('');

  // AI Generate modal (Staff only)
  const [aiGenOpen, setAiGenOpen] = useState(false);
  const [aiTopic, setAiTopic] = useState('');
  const [aiCount, setAiCount] = useState(5);

  const favoriteSet = useMemo(() => new Set(flags?.favoriteIds ?? []), [flags?.favoriteIds]);
  const bookmarkSet = useMemo(() => new Set(flags?.bookmarkIds ?? []), [flags?.bookmarkIds]);

  const filteredQuestions = useMemo(() => {
    let list = [...(data?.items ?? [])];
    if (onlyFavorites) {
      list = list.filter((q) => favoriteSet.has(q.id));
    }
    if (onlyBookmarked) {
      list = list.filter((q) => bookmarkSet.has(q.id));
    }
    if (sortOrder === 'difficulty') {
      const rank = { easy: 1, medium: 2, hard: 3 };
      list.sort((a, b) => rank[a.difficulty] - rank[b.difficulty]);
    }
    return list;
  }, [bookmarkSet, data?.items, favoriteSet, onlyBookmarked, onlyFavorites, sortOrder]);

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / 15));

  const handleToggleSolution = async (questionId: string) => {
    if (solutionsMap[questionId]) {
      setSolutionsMap((prev) => {
        const next = { ...prev };
        delete next[questionId];
        return next;
      });
      return;
    }

    setLoadingSolutionId(questionId);
    try {
      const res = await getQuestionStudySolution(questionId);
      setSolutionsMap((prev) => ({ ...prev, [questionId]: res }));
    } catch (err) {
      showToast({
        title: 'Không thể xem đáp án',
        description:
          err instanceof Error
            ? err.message
            : 'Bạn đang có bài thi chính thức chưa nộp hoặc chưa có quyền.',
        variant: 'warning',
      });
    } finally {
      setLoadingSolutionId(null);
    }
  };

  const handleSendReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !reportReason.trim()) return;
    try {
      await questionMut.reportError.mutateAsync({
        questionId: reportTarget.id,
        reason: reportReason,
      });
      showToast({ title: 'Đã gửi báo lỗi tới quản trị viên', variant: 'success' });
      setReportTarget(null);
      setReportReason('');
    } catch (err) {
      showToast({
        title: 'Không thể gửi báo lỗi',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSub = subjectId || subjects[0]?.id;
    if (!targetSub) return;
    try {
      const res = await ai.generateQuestions.mutateAsync({
        subjectId: targetSub,
        chapterId: chapterId || null,
        topic: aiTopic.trim() || undefined,
        count: Math.max(1, Math.min(15, Math.round(aiCount) || 5)),
      });
      showToast({
        title: `AI đã tạo ${res.createdCount} câu hỏi ở trạng thái chờ duyệt`,
        description: 'Vào Quản trị -> Ngân hàng câu hỏi để kiểm tra và phê duyệt.',
        variant: 'success',
      });
      setAiGenOpen(false);
      setAiTopic('');
    } catch (err) {
      showToast({
        title: 'Không thể tạo câu hỏi bằng AI',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Ngân hàng câu hỏi
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Tra cứu, lọc theo môn/chương, yêu thích, đánh dấu câu hỏi và ôn luyện 8 dạng câu hỏi.
          </p>
        </div>

        {isStaff && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={() => setAiGenOpen(true)}
            >
              AI tạo câu hỏi
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={() => setImportExportOpen(true)}
            >
              Nhập / Xuất
            </Button>
            <Button
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditingQuestion(null);
                setEditorOpen(true);
              }}
            >
              Tạo câu hỏi
            </Button>
          </div>
        )}
      </div>

      {/* Filters */}
      <Card className="space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <Input
            placeholder="Tìm nội dung câu hỏi..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            value={subjectId}
            placeholder="Tất cả môn học"
            onChange={(e) => {
              setSubjectId(e.target.value);
              setChapterId('');
              setPage(1);
            }}
            options={subjects.map((s) => ({
              value: s.id,
              label: `${s.code} — ${s.name}`,
            }))}
          />
          <Select
            value={chapterId}
            placeholder="Tất cả chương"
            disabled={!subjectId}
            onChange={(e) => {
              setChapterId(e.target.value);
              setPage(1);
            }}
            options={chapters.map((c) => ({
              value: c.id,
              label: `Chương ${c.chapter_number}: ${c.title}`,
            }))}
          />
          <Select
            value={questionType}
            onChange={(e) => {
              setQuestionType(e.target.value as QuestionType | 'all');
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'Tất cả dạng câu hỏi' },
              { value: 'single_choice', label: 'Trắc nghiệm 1 đáp án' },
              { value: 'multiple_choice', label: 'Nhiều đáp án' },
              { value: 'true_false', label: 'Đúng / Sai' },
              { value: 'fill_blank', label: 'Điền khuyết' },
              { value: 'essay', label: 'Tự luận' },
              { value: 'case_study', label: 'Tình huống' },
              { value: 'image_based', label: 'Hình ảnh' },
              { value: 'formula_based', label: 'Công thức' },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty | 'all')}
              options={[
                { value: 'all', label: 'Mọi độ khó' },
                { value: 'easy', label: 'Dễ' },
                { value: 'medium', label: 'Trung bình' },
                { value: 'hard', label: 'Khó' },
              ]}
              className="w-40"
            />
            <Select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'newest' | 'difficulty')}
              options={[
                { value: 'newest', label: 'Mới nhất' },
                { value: 'difficulty', label: 'Theo độ khó' },
              ]}
              className="w-40"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={onlyFavorites ? 'primary' : 'outline'}
              leftIcon={<Heart className="h-3.5 w-3.5" />}
              onClick={() => setOnlyFavorites((v) => !v)}
            >
              Yêu thích ({favoriteSet.size})
            </Button>
            <Button
              size="sm"
              variant={onlyBookmarked ? 'primary' : 'outline'}
              leftIcon={<Bookmark className="h-3.5 w-3.5" />}
              onClick={() => setOnlyBookmarked((v) => !v)}
            >
              Đánh dấu ({bookmarkSet.size})
            </Button>
          </div>
        </div>
      </Card>

      {/* Questions List */}
      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="space-y-3">
              <Skeleton className="h-4 w-1/4" />
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </Card>
          ))}
        </div>
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : filteredQuestions.length === 0 ? (
        <EmptyState
          title="Không tìm thấy câu hỏi nào"
          description="Thử thay đổi bộ lọc tìm kiếm hoặc bỏ lọc yêu thích/đánh dấu."
        />
      ) : (
        <div className="space-y-4">
          {filteredQuestions.map((q) => {
            const isFav = favoriteSet.has(q.id);
            const isBm = bookmarkSet.has(q.id);
            const sol = solutionsMap[q.id];
            const opts = Array.isArray(q.options)
              ? (q.options as unknown as QuestionOption[])
              : [];

            return (
              <Card
                key={q.id}
                className={`space-y-3 ${
                  highlightedQuestionId === q.id
                    ? 'ring-2 ring-[var(--color-primary)] border-[var(--color-primary)]'
                    : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="neutral">{q.question_type}</Badge>
                    <Badge
                      variant={
                        q.difficulty === 'easy'
                          ? 'success'
                          : q.difficulty === 'hard'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {q.difficulty}
                    </Badge>
                    {q.status !== 'approved' && <Badge variant="warning">{q.status}</Badge>}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        void questionMut.toggleFavorite.mutateAsync({
                          questionId: q.id,
                          isCurrentlyFavorite: isFav,
                        })
                      }
                      className={`rounded-lg p-1.5 transition-colors ${
                        isFav
                          ? 'text-rose-500 bg-rose-50 dark:bg-rose-950/40'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                      }`}
                      aria-label="Yêu thích"
                    >
                      <Heart className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void questionMut.toggleBookmark.mutateAsync({
                          questionId: q.id,
                          isCurrentlyBookmarked: isBm,
                        })
                      }
                      className={`rounded-lg p-1.5 transition-colors ${
                        isBm
                          ? 'text-[var(--color-primary)] bg-[var(--color-primary-light)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                      }`}
                      aria-label="Đánh dấu"
                    >
                      <Bookmark className="h-4 w-4" fill={isBm ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportTarget(q)}
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                      aria-label="Báo lỗi câu hỏi"
                    >
                      <Flag className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {q.case_context && (
                  <div className="rounded-lg bg-[var(--bg-muted)]/50 p-3 text-xs">
                    <MarkdownRenderer content={q.case_context} />
                  </div>
                )}

                <div className="text-sm font-medium text-[var(--text-primary)]">
                  <MarkdownRenderer content={q.stem} />
                </div>

                {q.formula_latex && <MathRenderer formula={q.formula_latex} displayMode />}

                {q.media_path && (
                  <QuestionMediaPreview
                    mediaPath={q.media_path}
                    alt={`Hình minh họa: ${q.stem.slice(0, 60)}`}
                  />
                )}

                {opts.length > 0 && (
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs">
                    {opts.map((o) => (
                      <div
                        key={o.key}
                        className="rounded-lg border border-[var(--border-default)] px-3 py-2 text-[var(--text-primary)]"
                      >
                        <span className="font-semibold text-[var(--color-primary)] mr-1.5">
                          {o.key}.
                        </span>
                        {o.text}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-default)]">
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    loading={loadingSolutionId === q.id}
                    onClick={() => void handleToggleSolution(q.id)}
                  >
                    {sol ? 'Ẩn đáp án' : 'Xem đáp án & giải thích'}
                  </Button>

                  {isStaff && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingQuestion(q);
                        setEditorOpen(true);
                      }}
                    >
                      Chỉnh sửa
                    </Button>
                  )}
                </div>

                {sol && (
                  <div className="rounded-xl border border-[var(--color-primary)]/30 bg-[var(--color-primary-light)]/35 p-3.5 text-xs space-y-1.5">
                    <p className="font-semibold text-[var(--color-primary)]">
                      Đáp án: {formatCorrectAnswerSummary(sol.correct_answer)}
                    </p>
                    {sol.explanation && <MarkdownRenderer content={sol.explanation} />}
                  </div>
                )}
              </Card>
            );
          })}

          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={data?.total}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Report Error Modal */}
      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        size="sm"
        title="Báo lỗi câu hỏi"
        footer={
          <>
            <Button variant="outline" onClick={() => setReportTarget(null)}>
              Hủy
            </Button>
            <Button
              type="submit"
              form="report-error-form"
              loading={questionMut.reportError.isPending}
            >
              Gửi báo lỗi
            </Button>
          </>
        }
      >
        <form
          id="report-error-form"
          onSubmit={(e) => void handleSendReport(e)}
          className="space-y-3"
        >
          <Textarea
            label="Mô tả lỗi sai (sai đáp án, lỗi công thức, chính tả...)"
            rows={4}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            required
          />
        </form>
      </Modal>

      {/* Staff Modals */}
      {isStaff && (
        <>
          <QuestionEditorModal
            open={editorOpen}
            onClose={() => setEditorOpen(false)}
            question={editingQuestion}
            defaultSubjectId={subjectId || undefined}
          />
          <QuestionImportExportModal
            open={importExportOpen}
            onClose={() => setImportExportOpen(false)}
            defaultSubjectId={subjectId || undefined}
            exportSourceQuestions={filteredQuestions}
          />
          <Modal
            open={aiGenOpen}
            onClose={() => setAiGenOpen(false)}
            size="sm"
            title="AI tạo câu hỏi chờ duyệt"
            description="Câu hỏi được tạo ở trạng thái pending_ai để giảng viên/admin kiểm duyệt trước khi công bố."
            footer={
              <>
                <Button variant="outline" onClick={() => setAiGenOpen(false)}>
                  Hủy
                </Button>
                <Button
                  type="submit"
                  form="ai-gen-q-form"
                  loading={ai.generateQuestions.isPending}
                >
                  Tạo câu hỏi AI
                </Button>
              </>
            }
          >
            <form
              id="ai-gen-q-form"
              onSubmit={(e) => void handleAiGenerate(e)}
              className="space-y-3"
            >
              <Input
                label="Chủ đề / Trọng tâm"
                placeholder="Ví dụ: Chức năng hoạch định trong Quản trị học"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
              />
              <Input
                label="Số lượng câu hỏi"
                type="number"
                min={1}
                max={15}
                value={aiCount}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setAiCount(Number.isNaN(n) ? 1 : Math.max(1, Math.min(15, Math.trunc(n) || 1)));
                }}
              />
            </form>
          </Modal>
        </>
      )}
    </div>
  );
}
