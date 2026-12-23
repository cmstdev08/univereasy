import { useMemo, useState, type FormEvent } from 'react';
import { Layers, Play, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  MathRenderer,
  Modal,
  Pagination,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui';
import { FlashcardStudyView } from '@/components/learning';
import { AiAssistantPanel } from '@/components/ai';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  useChapters,
  useDebounce,
  useFlashcardMutations,
  useFlashcards,
  useSubjects,
} from '@/hooks';
import type { FlashcardDeckFilter, FlashcardWithReview } from '@/services/flashcardService';
import { formatDateVi } from '@/utils/formatters';

const PAGE_SIZE = 12;

export function FlashcardsPage() {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [deck, setDeck] = useState<FlashcardDeckFilter>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [studying, setStudying] = useState(false);
  const [showAi, setShowAi] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FlashcardWithReview | null>(null);

  const [formSubjectId, setFormSubjectId] = useState('');
  const [formChapterId, setFormChapterId] = useState('');
  const [frontText, setFrontText] = useState('');
  const [backText, setBackText] = useState('');
  const [hintText, setHintText] = useState('');
  const [formulaLatex, setFormulaLatex] = useState('');

  const debouncedSearch = useDebounce(search, 250);

  const { data: subjects = [] } = useSubjects();
  const { data: chapters = [] } = useChapters(subjectId || undefined);
  const { data: formChapters = [] } = useChapters(formSubjectId || undefined);
  const {
    data: cards = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useFlashcards({
    subjectId: subjectId || undefined,
    chapterId: chapterId || undefined,
    deck,
    search: debouncedSearch || undefined,
  });

  const flashcardMut = useFlashcardMutations();
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const dueCount = useMemo(() => cards.filter((c) => c.isDue).length, [cards]);
  const wrongCount = useMemo(
    () => cards.filter((c) => Boolean(c.review?.was_wrong_last)).length,
    [cards]
  );

  const totalPages = Math.max(1, Math.ceil(cards.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedCards = cards.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openCreateModal = () => {
    setFormSubjectId(subjectId || subjects[0]?.id || '');
    setFormChapterId(chapterId || '');
    setFrontText('');
    setBackText('');
    setHintText('');
    setFormulaLatex('');
    setCreateOpen(true);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !formSubjectId || !frontText.trim() || !backText.trim()) {
      showToast({
        title: 'Thiếu thông tin thẻ',
        description: 'Vui lòng chọn môn học và nhập đầy đủ mặt trước, mặt sau.',
        variant: 'warning',
      });
      return;
    }

    try {
      await flashcardMut.create.mutateAsync({
        subject_id: formSubjectId,
        chapter_id: formChapterId || null,
        user_id: user.id,
        front_text: frontText.trim(),
        back_text: backText.trim(),
        hint: hintText.trim() || null,
        formula_latex: formulaLatex.trim() || null,
        is_public: false,
      });
      showToast({ title: 'Đã tạo thẻ Flashcard cá nhân', variant: 'success' });
      setCreateOpen(false);
    } catch (err) {
      showToast({
        title: 'Không thể tạo thẻ',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await flashcardMut.remove.mutateAsync(deleteTarget.id);
      showToast({ title: 'Đã xóa thẻ ghi nhớ', variant: 'success' });
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        title: 'Không thể xóa thẻ',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Flashcard &amp; Lặp lại ngắt quãng
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Ôn tập theo thuật toán SM-2: tự động lên lịch ôn lại và lọc các thẻ từng nhớ sai.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            leftIcon={<Sparkles className="h-4 w-4" />}
            onClick={() => setShowAi((prev) => !prev)}
          >
            AI tạo thẻ
          </Button>
          <Button
            variant="outline"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreateModal}
          >
            Thêm thẻ mới
          </Button>
          <Button
            disabled={cards.length === 0}
            leftIcon={<Play className="h-4 w-4" />}
            onClick={() => setStudying((prev) => !prev)}
          >
            {studying ? 'Danh sách thẻ' : `Bắt đầu ôn (${cards.length})`}
          </Button>
        </div>
      </div>

      {showAi && (
        <AiAssistantPanel
          subjectId={subjectId || subjects[0]?.id}
          chapterId={chapterId || undefined}
          defaultAction="generate_flashcards"
        />
      )}

      {/* Quick Stats */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card padding="sm" className="flex items-center justify-between">
          <span className="text-xs text-[var(--text-secondary)]">Tổng số thẻ</span>
          <Badge variant="neutral" size="md">
            {cards.length} thẻ
          </Badge>
        </Card>
        <Card padding="sm" className="flex items-center justify-between">
          <span className="text-xs text-[var(--text-secondary)]">Đến hạn ôn tập</span>
          <Badge variant="primary" size="md">
            {dueCount} thẻ
          </Badge>
        </Card>
        <Card padding="sm" className="flex items-center justify-between">
          <span className="text-xs text-[var(--text-secondary)]">Thẻ cần ôn kỹ (từng sai)</span>
          <Badge variant="warning" size="md">
            {wrongCount} thẻ
          </Badge>
        </Card>
      </div>

      {/* Filters */}
      {!studying && (
        <Card>
          <div className="grid gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <Input
                label="Tìm thẻ"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                leftIcon={<Search className="h-4 w-4" />}
                placeholder="Nội dung mặt trước hoặc mặt sau..."
              />
            </div>
            <div className="md:col-span-3">
              <Select
                label="Môn học"
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setChapterId('');
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'Tất cả môn học' },
                  ...subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` })),
                ]}
              />
            </div>
            <div className="md:col-span-2">
              <Select
                label="Chương"
                value={chapterId}
                disabled={!subjectId}
                onChange={(e) => {
                  setChapterId(e.target.value);
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'Tất cả' },
                  ...chapters.map((c) => ({ value: c.id, label: `Chương ${c.chapter_number}` })),
                ]}
              />
            </div>
            <div className="md:col-span-3">
              <Select
                label="Bộ lọc ôn tập"
                value={deck}
                onChange={(e) => {
                  setDeck(e.target.value as FlashcardDeckFilter);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'Tất cả thẻ' },
                  { value: 'due', label: 'Đến hạn hôm nay' },
                  { value: 'wrong', label: 'Thẻ từng sai' },
                  { value: 'personal', label: 'Thẻ cá nhân của tôi' },
                  { value: 'public', label: 'Thẻ hệ thống' },
                ]}
              />
            </div>
          </div>
        </Card>
      )}

      {/* Study Mode OR Card Grid */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-40 w-full" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Không thể tải danh sách Flashcard.'}
          onRetry={() => void refetch()}
        />
      ) : studying ? (
        <FlashcardStudyView cards={cards} onExitStudy={() => setStudying(false)} />
      ) : pagedCards.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-6 w-6" />}
          title="Chưa có thẻ Flashcard nào"
          description="Tạo thẻ ghi nhớ cá nhân hoặc dùng AI trích xuất nhanh từ nội dung bài học."
          action={
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateModal}>
              Tạo thẻ đầu tiên
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pagedCards.map((card) => {
              const subj = subjectMap.get(card.subject_id);
              const canDelete =
                card.user_id === user?.id ||
                profile?.role === 'admin' ||
                profile?.role === 'teacher';
              return (
                <Card key={card.id} className="flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {subj && <Badge variant="neutral">{subj.code}</Badge>}
                        {card.isDue ? (
                          <Badge variant="primary">Đến hạn</Badge>
                        ) : (
                          <Badge variant="success">Đã ôn</Badge>
                        )}
                        {card.review?.was_wrong_last && <Badge variant="warning">Từng sai</Badge>}
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          aria-label="Xóa thẻ"
                          onClick={() => setDeleteTarget(card)}
                          className="text-[var(--text-secondary)] hover:text-[var(--color-danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {card.front_text}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-3">
                      {card.back_text}
                    </p>
                    {card.formula_latex && (
                      <div className="pt-1">
                        <MathRenderer formula={card.formula_latex} />
                      </div>
                    )}
                  </div>

                  <div className="border-t border-[var(--border-default)] pt-2 text-[11px] text-[var(--text-secondary)]">
                    {card.review
                      ? `Ôn lại: ${formatDateVi(card.review.next_review_at)} (EF ${card.review.ease_factor})`
                      : 'Chưa học lần nào'}
                  </div>
                </Card>
              );
            })}
          </div>

          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={cards.length}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Create Card Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        size="md"
        title="Tạo thẻ Flashcard cá nhân"
      >
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Môn học"
              value={formSubjectId}
              onChange={(e) => {
                setFormSubjectId(e.target.value);
                setFormChapterId('');
              }}
              options={subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))}
            />
            <Select
              label="Chương (tùy chọn)"
              value={formChapterId}
              disabled={!formSubjectId}
              onChange={(e) => setFormChapterId(e.target.value)}
              options={[
                { value: '', label: 'Không chọn chương' },
                ...formChapters.map((c) => ({
                  value: c.id,
                  label: `Chương ${c.chapter_number}`,
                })),
              ]}
            />
          </div>

          <Textarea
            label="Mặt trước (Thuật ngữ / Câu hỏi)"
            value={frontText}
            onChange={(e) => setFrontText(e.target.value)}
            required
            rows={2}
          />
          <Textarea
            label="Mặt sau (Định nghĩa / Đáp án)"
            value={backText}
            onChange={(e) => setBackText(e.target.value)}
            required
            rows={3}
          />
          <Input
            label="Gợi ý nhớ (tùy chọn)"
            value={hintText}
            onChange={(e) => setHintText(e.target.value)}
          />
          <Input
            label="Công thức LaTeX (tùy chọn)"
            value={formulaLatex}
            onChange={(e) => setFormulaLatex(e.target.value)}
            placeholder="Ví dụ: WACC = w_d r_d (1-T) + w_e r_e"
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" loading={flashcardMut.create.isPending}>
              Lưu thẻ
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={flashcardMut.remove.isPending}
        title="Xóa thẻ Flashcard?"
        description="Thẻ ghi nhớ và lịch sử ôn tập của thẻ này sẽ bị xóa."
        confirmLabel="Xóa thẻ"
      />
    </div>
  );
}
