import { useMemo, useState, type FormEvent } from 'react';
import { BookMarked, Edit3, Plus, Search, Trash2 } from 'lucide-react';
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
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  useChapters,
  useDebounce,
  useGlossaryMutations,
  useGlossaryTerms,
  useSubjects,
} from '@/hooks';
import type { GlossaryTerm } from '@/types/domain';

export interface GlossaryManagerProps {
  defaultSubjectId?: string;
  defaultChapterId?: string;
  allowManage?: boolean;
}

const PAGE_SIZE = 12;

export function GlossaryManager({
  defaultSubjectId = '',
  defaultChapterId = '',
  allowManage,
}: GlossaryManagerProps) {
  const { profile, user } = useAuth();
  const { showToast } = useToast();
  const canManage =
    allowManage ?? (profile?.role === 'teacher' || profile?.role === 'admin');

  const [subjectId, setSubjectId] = useState(defaultSubjectId);
  const [chapterId, setChapterId] = useState(defaultChapterId);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search, 300);

  const { data: subjects = [] } = useSubjects();
  const { data: chapters = [] } = useChapters(subjectId || undefined);
  const {
    data: terms = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useGlossaryTerms({
    subjectId: subjectId || undefined,
    chapterId: chapterId || undefined,
    search: debouncedSearch || undefined,
  });

  const glossaryMut = useGlossaryMutations();

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTerm, setEditingTerm] = useState<GlossaryTerm | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GlossaryTerm | null>(null);

  const [formSubjectId, setFormSubjectId] = useState(defaultSubjectId);
  const [formChapterId, setFormChapterId] = useState(defaultChapterId);
  const [formTerm, setFormTerm] = useState('');
  const [formEnglishTerm, setFormEnglishTerm] = useState('');
  const [formDefinition, setFormDefinition] = useState('');
  const [formFormula, setFormFormula] = useState('');
  const [formExample, setFormExample] = useState('');

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const totalPages = Math.max(1, Math.ceil(terms.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedTerms = terms.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openCreateModal = () => {
    setEditingTerm(null);
    setFormSubjectId(subjectId || subjects[0]?.id || '');
    setFormChapterId(chapterId || '');
    setFormTerm('');
    setFormEnglishTerm('');
    setFormDefinition('');
    setFormFormula('');
    setFormExample('');
    setEditorOpen(true);
  };

  const openEditModal = (t: GlossaryTerm) => {
    setEditingTerm(t);
    setFormSubjectId(t.subject_id);
    setFormChapterId(t.chapter_id ?? '');
    setFormTerm(t.term);
    setFormEnglishTerm(t.english_term ?? '');
    setFormDefinition(t.definition);
    setFormFormula(t.formula_latex ?? '');
    setFormExample(t.example ?? '');
    setEditorOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!formSubjectId || !formTerm.trim() || !formDefinition.trim()) {
      showToast({
        title: 'Thiếu thông tin bắt buộc',
        description: 'Vui lòng chọn môn học và nhập thuật ngữ, định nghĩa.',
        variant: 'warning',
      });
      return;
    }

    try {
      if (editingTerm) {
        await glossaryMut.update.mutateAsync({
          id: editingTerm.id,
          payload: {
            subject_id: formSubjectId,
            chapter_id: formChapterId || null,
            term: formTerm.trim(),
            english_term: formEnglishTerm.trim() || null,
            definition: formDefinition.trim(),
            formula_latex: formFormula.trim() || null,
            example: formExample.trim() || null,
          },
        });
        showToast({ title: 'Đã cập nhật thuật ngữ', variant: 'success' });
      } else {
        await glossaryMut.create.mutateAsync({
          subject_id: formSubjectId,
          chapter_id: formChapterId || null,
          term: formTerm.trim(),
          english_term: formEnglishTerm.trim() || null,
          definition: formDefinition.trim(),
          formula_latex: formFormula.trim() || null,
          example: formExample.trim() || null,
          created_by: user?.id ?? null,
        });
        showToast({ title: 'Đã thêm thuật ngữ mới', variant: 'success' });
      }
      setEditorOpen(false);
    } catch (err) {
      showToast({
        title: 'Không thể lưu thuật ngữ',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await glossaryMut.remove.mutateAsync(deleteTarget.id);
      showToast({ title: 'Đã xóa thuật ngữ', variant: 'success' });
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        title: 'Không thể xóa thuật ngữ',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Filters */}
      <Card>
        <div className="grid gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-5">
            <Input
              label="Tìm thuật ngữ"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
              placeholder="Tìm theo tên tiếng Việt, tiếng Anh hoặc định nghĩa..."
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
                ...chapters.map((c) => ({
                  value: c.id,
                  label: `Chương ${c.chapter_number}`,
                })),
              ]}
            />
          </div>
          <div className="md:col-span-2 flex justify-end">
            {canManage && (
              <Button
                fullWidth
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={openCreateModal}
              >
                Thêm từ
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Content */}
      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-40 w-full" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Không thể tải từ điển thuật ngữ.'}
          onRetry={() => void refetch()}
        />
      ) : pagedTerms.length === 0 ? (
        <EmptyState
          icon={<BookMarked className="h-6 w-6" />}
          title="Chưa tìm thấy thuật ngữ phù hợp"
          description="Hãy thay đổi từ khóa tìm kiếm hoặc chọn môn học khác."
          action={
            canManage ? (
              <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateModal}>
                Thêm thuật ngữ đầu tiên
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pagedTerms.map((item) => {
              const subj = subjectMap.get(item.subject_id);
              return (
                <Card key={item.id} className="flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-[var(--text-primary)]">
                          {item.term}
                        </h3>
                        {item.english_term && (
                          <p className="text-xs font-medium text-[var(--color-primary)]">
                            {item.english_term}
                          </p>
                        )}
                      </div>
                      {subj && <Badge variant="neutral">{subj.code}</Badge>}
                    </div>

                    <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                      {item.definition}
                    </p>

                    {item.formula_latex && (
                      <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)]/40 p-2">
                        <MathRenderer formula={item.formula_latex} />
                      </div>
                    )}

                    {item.example && (
                      <p className="text-xs text-[var(--text-secondary)]">
                        <span className="font-semibold">Ví dụ:</span> {item.example}
                      </p>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex justify-end gap-1.5 border-t border-[var(--border-default)] pt-2.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                        onClick={() => openEditModal(item)}
                      >
                        Sửa
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        leftIcon={<Trash2 className="h-3.5 w-3.5 text-[var(--color-danger)]" />}
                        onClick={() => setDeleteTarget(item)}
                      >
                        Xóa
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={terms.length}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Editor Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        size="md"
        title={editingTerm ? 'Chỉnh sửa thuật ngữ' : 'Thêm thuật ngữ mới'}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
          <Select
            label="Môn học"
            value={formSubjectId}
            onChange={(e) => setFormSubjectId(e.target.value)}
            options={subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))}
          />
          <Input
            label="Thuật ngữ tiếng Việt"
            value={formTerm}
            onChange={(e) => setFormTerm(e.target.value)}
            required
            placeholder="Ví dụ: Chi phí cơ hội"
          />
          <Input
            label="Thuật ngữ tiếng Anh (tùy chọn)"
            value={formEnglishTerm}
            onChange={(e) => setFormEnglishTerm(e.target.value)}
            placeholder="Ví dụ: Opportunity Cost"
          />
          <Textarea
            label="Định nghĩa"
            value={formDefinition}
            onChange={(e) => setFormDefinition(e.target.value)}
            required
            rows={3}
          />
          <Input
            label="Công thức LaTeX (tùy chọn)"
            value={formFormula}
            onChange={(e) => setFormFormula(e.target.value)}
            placeholder="Ví dụ: ROE = \\frac{LNST}{VCSH}"
          />
          <Textarea
            label="Ví dụ thực tế (tùy chọn)"
            value={formExample}
            onChange={(e) => setFormExample(e.target.value)}
            rows={2}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditorOpen(false)}>
              Hủy
            </Button>
            <Button
              type="submit"
              loading={glossaryMut.create.isPending || glossaryMut.update.isPending}
            >
              {editingTerm ? 'Cập nhật' : 'Lưu thuật ngữ'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={glossaryMut.remove.isPending}
        title="Xóa thuật ngữ khỏi từ điển?"
        description={`Bạn có chắc muốn xóa thuật ngữ "${deleteTarget?.term ?? ''}"?`}
        confirmLabel="Xóa thuật ngữ"
      />
    </div>
  );
}
