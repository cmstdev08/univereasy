import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  TableSkeleton,
  Textarea,
} from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import {
  useChapterMutations,
  useChapters,
  useSubjectMutations,
  useSubjects,
} from '@/hooks/useSubjects';
import type { Chapter, Subject } from '@/types/domain';

function slugifyVi(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function SubjectAdminPanel() {
  const { showToast } = useToast();
  const { data: subjects = [], isLoading, isError, refetch } = useSubjects({
    includeInactive: true,
  });
  const subjectMut = useSubjectMutations();

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const effectiveSubjectId = selectedSubjectId || subjects[0]?.id || '';
  const { data: chapters = [], isLoading: loadingChapters } = useChapters(
    effectiveSubjectId || undefined
  );
  const chapterMut = useChapterMutations(effectiveSubjectId || undefined);

  // Subject Modal State
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subSlug, setSubSlug] = useState('');
  const [subCategory, setSubCategory] = useState('Quản trị & Kinh doanh');
  const [subCredits, setSubCredits] = useState(3);
  const [subDesc, setSubDesc] = useState('');
  const [subActive, setSubActive] = useState(true);

  // Chapter Modal State
  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [editingChapter, setEditingChapter] = useState<Chapter | null>(null);
  const [chapNum, setChapNum] = useState(1);
  const [chapTitle, setChapTitle] = useState('');
  const [chapSummary, setChapSummary] = useState('');
  const [chapTheory, setChapTheory] = useState('');
  const [chapKeyPoints, setChapKeyPoints] = useState('');

  // Confirm delete
  const [deleteTarget, setDeleteTarget] = useState<
    { type: 'subject'; item: Subject } | { type: 'chapter'; item: Chapter } | null
  >(null);

  useEffect(() => {
    if (!selectedSubjectId && subjects.length > 0) {
      setSelectedSubjectId(subjects[0].id);
    }
  }, [selectedSubjectId, subjects]);

  const openSubjectModal = (subject?: Subject) => {
    if (subject) {
      setEditingSubject(subject);
      setSubCode(subject.code);
      setSubName(subject.name);
      setSubSlug(subject.slug);
      setSubCategory(subject.category);
      setSubCredits(subject.credits);
      setSubDesc(subject.description ?? '');
      setSubActive(subject.is_active);
    } else {
      setEditingSubject(null);
      setSubCode('');
      setSubName('');
      setSubSlug('');
      setSubCategory('Quản trị & Kinh doanh');
      setSubCredits(3);
      setSubDesc('');
      setSubActive(true);
    }
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subCode.trim() || !subName.trim()) {
      showToast({ title: 'Vui lòng nhập mã và tên môn học', variant: 'warning' });
      return;
    }

    const payload = {
      code: subCode.trim().toUpperCase(),
      name: subName.trim(),
      slug: subSlug.trim() || slugifyVi(subName),
      category: subCategory.trim() || 'Kinh tế',
      credits: Math.max(1, Number(subCredits) || 3),
      description: subDesc.trim() || null,
      is_active: subActive,
      sort_order: editingSubject?.sort_order ?? subjects.length + 1,
    };

    try {
      if (editingSubject) {
        await subjectMut.update.mutateAsync({ id: editingSubject.id, payload });
        showToast({ title: 'Đã cập nhật môn học', variant: 'success' });
      } else {
        const created = await subjectMut.create.mutateAsync(payload);
        setSelectedSubjectId(created.id);
        showToast({ title: 'Đã thêm môn học mới', variant: 'success' });
      }
      setSubjectModalOpen(false);
    } catch (err) {
      showToast({
        title: 'Lỗi lưu môn học',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const openChapterModal = (chapter?: Chapter) => {
    if (chapter) {
      setEditingChapter(chapter);
      setChapNum(chapter.chapter_number);
      setChapTitle(chapter.title);
      setChapSummary(chapter.summary ?? '');
      setChapTheory(chapter.theory_markdown ?? '');
      const kps = Array.isArray(chapter.key_points) ? chapter.key_points.map(String) : [];
      setChapKeyPoints(kps.join('\n'));
    } else {
      setEditingChapter(null);
      setChapNum(chapters.length + 1);
      setChapTitle('');
      setChapSummary('');
      setChapTheory('');
      setChapKeyPoints('');
    }
    setChapterModalOpen(true);
  };

  const handleSaveChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSubjectId || !chapTitle.trim()) {
      showToast({ title: 'Vui lòng nhập tên chương học', variant: 'warning' });
      return;
    }

    const keyPointsArr = chapKeyPoints
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      subject_id: effectiveSubjectId,
      chapter_number: Math.max(1, Number(chapNum) || 1),
      title: chapTitle.trim(),
      summary: chapSummary.trim() || null,
      theory_markdown: chapTheory.trim() || null,
      key_points: keyPointsArr,
      sort_order: editingChapter?.sort_order ?? chapters.length + 1,
    };

    try {
      if (editingChapter) {
        await chapterMut.update.mutateAsync({ id: editingChapter.id, payload });
        showToast({ title: 'Đã cập nhật chương học', variant: 'success' });
      } else {
        await chapterMut.create.mutateAsync(payload);
        showToast({ title: 'Đã thêm chương học mới', variant: 'success' });
      }
      setChapterModalOpen(false);
    } catch (err) {
      showToast({
        title: 'Lỗi lưu chương học',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const moveSubject = async (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= subjects.length) return;
    const ids = subjects.map((s) => s.id);
    const tmp = ids[idx];
    ids[idx] = ids[targetIdx];
    ids[targetIdx] = tmp;
    await subjectMut.reorder.mutateAsync(ids);
  };

  const moveChapter = async (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= chapters.length) return;
    const ids = chapters.map((c) => c.id);
    const tmp = ids[idx];
    ids[idx] = ids[targetIdx];
    ids[targetIdx] = tmp;
    await chapterMut.reorder.mutateAsync(ids);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.type === 'subject') {
        await subjectMut.remove.mutateAsync(deleteTarget.item.id);
        if (selectedSubjectId === deleteTarget.item.id) setSelectedSubjectId('');
        showToast({ title: 'Đã xóa môn học', variant: 'success' });
      } else {
        await chapterMut.remove.mutateAsync(deleteTarget.item.id);
        showToast({ title: 'Đã xóa chương học', variant: 'success' });
      }
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        title: 'Không thể xóa',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  if (isLoading) return <TableSkeleton rows={6} cols={4} />;
  if (isError) return <ErrorState onRetry={() => void refetch()} />;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Subjects Column */}
      <Card className="lg:col-span-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Danh sách môn học ({subjects.length})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Chọn môn để quản lý chương học bên phải.
            </p>
          </div>
          <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => openSubjectModal()}>
            Thêm môn
          </Button>
        </div>

        {subjects.length === 0 ? (
          <EmptyState title="Chưa có môn học" description="Thêm môn học đầu tiên cho hệ thống." />
        ) : (
          <div className="divide-y divide-[var(--border-default)] max-h-[540px] overflow-y-auto">
            {subjects.map((sub, idx) => {
              const selected = sub.id === effectiveSubjectId;
              return (
                <div
                  key={sub.id}
                  onClick={() => setSelectedSubjectId(sub.id)}
                  className={`flex cursor-pointer items-center justify-between gap-2 py-2.5 px-2 rounded-lg transition-colors ${
                    selected ? 'bg-[var(--color-primary-light)]/60' : 'hover:bg-[var(--bg-muted)]/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant={selected ? 'primary' : 'neutral'}>{sub.code}</Badge>
                      <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {sub.name}
                      </span>
                      {!sub.is_active && <Badge variant="warning">Ẩn</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {sub.category} • {sub.credits} tín chỉ
                    </p>
                  </div>
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void moveSubject(idx, -1)}
                      className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] disabled:opacity-30"
                      aria-label="Di chuyển lên"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === subjects.length - 1}
                      onClick={() => void moveSubject(idx, 1)}
                      className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] disabled:opacity-30"
                      aria-label="Di chuyển xuống"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openSubjectModal(sub)}
                      className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                      aria-label="Sửa môn học"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ type: 'subject', item: sub })}
                      className="rounded p-1 text-[var(--color-danger)] hover:bg-red-50 dark:hover:bg-red-950/40"
                      aria-label="Xóa môn học"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Chapters Column */}
      <Card className="lg:col-span-7 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="h-5 w-5 text-[var(--color-primary)] shrink-0" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-[var(--text-primary)]">
                Chương học ({chapters.length})
              </h2>
              <p className="truncate text-xs text-[var(--text-secondary)]">
                {subjects.find((s) => s.id === effectiveSubjectId)?.name ?? 'Chưa chọn môn'}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            disabled={!effectiveSubjectId}
            onClick={() => openChapterModal()}
          >
            Thêm chương
          </Button>
        </div>

        {loadingChapters ? (
          <TableSkeleton rows={4} cols={3} />
        ) : chapters.length === 0 ? (
          <EmptyState
            title="Chưa có chương nào"
            description="Thêm các chương lý thuyết, công thức và bài tập cho môn học này."
          />
        ) : (
          <div className="divide-y divide-[var(--border-default)] max-h-[540px] overflow-y-auto">
            {chapters.map((ch, idx) => (
              <div key={ch.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Chương {ch.chapter_number}: {ch.title}
                  </p>
                  {ch.summary && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                      {ch.summary}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void moveChapter(idx, -1)}
                    className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] disabled:opacity-30"
                    aria-label="Lên"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === chapters.length - 1}
                    onClick={() => void moveChapter(idx, 1)}
                    className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] disabled:opacity-30"
                    aria-label="Xuống"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openChapterModal(ch)}
                    className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                    aria-label="Sửa chương"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ type: 'chapter', item: ch })}
                    className="rounded p-1 text-[var(--color-danger)] hover:bg-red-50 dark:hover:bg-red-950/40"
                    aria-label="Xóa chương"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Subject Modal */}
      <Modal
        open={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        size="md"
        title={editingSubject ? 'Chỉnh sửa môn học' : 'Thêm môn học mới'}
        footer={
          <>
            <Button variant="outline" onClick={() => setSubjectModalOpen(false)}>
              Hủy
            </Button>
            <Button
              type="submit"
              form="admin-subject-form"
              loading={subjectMut.create.isPending || subjectMut.update.isPending}
            >
              Lưu môn học
            </Button>
          </>
        }
      >
        <form id="admin-subject-form" onSubmit={(e) => void handleSaveSubject(e)} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Mã môn"
              placeholder="Ví dụ: QTH"
              value={subCode}
              onChange={(e) => setSubCode(e.target.value)}
              required
            />
            <Input
              label="Số tín chỉ"
              type="number"
              min={1}
              max={10}
              value={subCredits}
              onChange={(e) => setSubCredits(Number(e.target.value))}
            />
          </div>
          <Input
            label="Tên môn học"
            value={subName}
            onChange={(e) => {
              setSubName(e.target.value);
              if (!editingSubject) setSubSlug(slugifyVi(e.target.value));
            }}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Đường dẫn (Slug)"
              value={subSlug}
              onChange={(e) => setSubSlug(e.target.value)}
            />
            <Input
              label="Nhóm ngành"
              value={subCategory}
              onChange={(e) => setSubCategory(e.target.value)}
            />
          </div>
          <Textarea
            label="Mô tả ngắn"
            rows={2}
            value={subDesc}
            onChange={(e) => setSubDesc(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={subActive}
              onChange={(e) => setSubActive(e.target.checked)}
              className="accent-[var(--color-primary)]"
            />
            <span>Hiển thị môn học cho sinh viên</span>
          </label>
        </form>
      </Modal>

      {/* Chapter Modal */}
      <Modal
        open={chapterModalOpen}
        onClose={() => setChapterModalOpen(false)}
        size="lg"
        title={editingChapter ? 'Cập nhật chương học' : 'Thêm chương học mới'}
        footer={
          <>
            <Button variant="outline" onClick={() => setChapterModalOpen(false)}>
              Hủy
            </Button>
            <Button
              type="submit"
              form="admin-chapter-form"
              loading={chapterMut.create.isPending || chapterMut.update.isPending}
            >
              Lưu chương học
            </Button>
          </>
        }
      >
        <form id="admin-chapter-form" onSubmit={(e) => void handleSaveChapter(e)} className="space-y-3">
          <div className="grid grid-cols-4 gap-3">
            <Input
              label="Số chương"
              type="number"
              min={1}
              value={chapNum}
              onChange={(e) => setChapNum(Number(e.target.value))}
            />
            <div className="col-span-3">
              <Input
                label="Tên chương"
                value={chapTitle}
                onChange={(e) => setChapTitle(e.target.value)}
                required
              />
            </div>
          </div>
          <Textarea
            label="Tóm tắt chương"
            rows={2}
            value={chapSummary}
            onChange={(e) => setChapSummary(e.target.value)}
          />
          <Textarea
            label="Lý thuyết chi tiết (Markdown + LaTeX)"
            rows={6}
            value={chapTheory}
            onChange={(e) => setChapTheory(e.target.value)}
          />
          <Textarea
            label="Kiến thức trọng tâm (mỗi dòng 1 ý)"
            rows={3}
            value={chapKeyPoints}
            onChange={(e) => setChapKeyPoints(e.target.value)}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={
          deleteTarget?.type === 'subject'
            ? `Xóa môn học "${deleteTarget.item.name}"?`
            : `Xóa chương "${deleteTarget?.item.title}"?`
        }
        description="Thao tác này không thể hoàn tác và sẽ xóa các dữ liệu phụ thuộc liên quan."
        confirmLabel="Xóa vĩnh viễn"
        loading={subjectMut.remove.isPending || chapterMut.remove.isPending}
      />
    </div>
  );
}
