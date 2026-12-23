import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Edit3,
  NotebookPen,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  MarkdownRenderer,
  MathRenderer,
  Pagination,
  Select,
  Skeleton,
} from '@/components/ui';
import { NoteEditorModal } from '@/components/learning';
import { useToast } from '@/contexts/ToastContext';
import {
  useDebounce,
  useNoteMutations,
  usePersonalNotes,
  useSignedUrls,
  useSubjects,
} from '@/hooks';
import type { PersonalNote } from '@/types/domain';
import { formatDateTimeVi } from '@/utils/formatters';

const PAGE_SIZE = 9;

function parseFormulas(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(String).filter(Boolean);
}

export function NotesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const [subjectId, setSubjectId] = useState('');
  const [onlyImportant, setOnlyImportant] = useState(false);
  const [onlyWrongQuestions, setOnlyWrongQuestions] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<PersonalNote | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PersonalNote | null>(null);

  const debouncedSearch = useDebounce(search, 250);

  const { data: subjects = [] } = useSubjects();
  const {
    data: notes = [],
    isLoading,
    isError,
    error,
    refetch,
  } = usePersonalNotes({
    subjectId: subjectId || undefined,
    onlyImportant,
    onlyWrongQuestions,
    search: debouncedSearch || undefined,
  });

  const noteMut = useNoteMutations();
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  // Open ?note=<id> from Global Search
  const targetNoteId = searchParams.get('note');
  useEffect(() => {
    if (!targetNoteId || notes.length === 0) return;
    const found = notes.find((n) => n.id === targetNoteId);
    if (found) {
      setEditingNote(found);
      setEditorOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('note');
      setSearchParams(next, { replace: true });
    }
  }, [notes, searchParams, setSearchParams, targetNoteId]);

  const allAttachmentPaths = useMemo(
    () => notes.flatMap((n) => n.attachment_paths ?? []),
    [notes]
  );
  const { data: signedAttachments = {} } = useSignedUrls('study-materials', allAttachmentPaths);

  const totalPages = Math.max(1, Math.ceil(notes.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedNotes = notes.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openCreate = () => {
    setEditingNote(null);
    setEditorOpen(true);
  };

  const openEdit = (note: PersonalNote) => {
    setEditingNote(note);
    setEditorOpen(true);
  };

  const handleToggleImportant = async (note: PersonalNote) => {
    try {
      await noteMut.update.mutateAsync({
        id: note.id,
        payload: { is_important: !note.is_important },
      });
    } catch (err) {
      showToast({
        title: 'Không thể cập nhật ghi chú',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await noteMut.remove.mutateAsync(deleteTarget);
      showToast({ title: 'Đã xóa ghi chú cá nhân', variant: 'success' });
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        title: 'Không thể xóa ghi chú',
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
            Sổ tay cá nhân
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Lưu trữ tóm tắt môn học, công thức LaTeX, hình ảnh và nhật ký câu hỏi từng làm sai.
          </p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
          Tạo ghi chú mới
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <div className="grid gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-5">
            <Input
              label="Tìm ghi chú"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
              placeholder="Tìm theo tiêu đề hoặc nội dung..."
            />
          </div>
          <div className="md:col-span-3">
            <Select
              label="Môn học"
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'Tất cả môn học' },
                ...subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` })),
              ]}
            />
          </div>
          <div className="md:col-span-4 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={onlyImportant ? 'secondary' : 'outline'}
              leftIcon={<Star className="h-3.5 w-3.5" />}
              onClick={() => {
                setOnlyImportant((prev) => !prev);
                setPage(1);
              }}
            >
              Quan trọng
            </Button>
            <Button
              size="sm"
              variant={onlyWrongQuestions ? 'secondary' : 'outline'}
              leftIcon={<AlertCircle className="h-3.5 w-3.5" />}
              onClick={() => {
                setOnlyWrongQuestions((prev) => !prev);
                setPage(1);
              }}
            >
              Câu hỏi sai
            </Button>
          </div>
        </div>
      </Card>

      {/* Notes Grid */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-48 w-full" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Không thể tải sổ tay cá nhân.'}
          onRetry={() => void refetch()}
        />
      ) : pagedNotes.length === 0 ? (
        <EmptyState
          icon={<NotebookPen className="h-6 w-6" />}
          title="Chưa có ghi chú nào"
          description="Hãy tạo ghi chú đầu tiên để tổng hợp kiến thức hoặc lưu lại câu hỏi cần ôn."
          action={
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Tạo ghi chú mới
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pagedNotes.map((note) => {
              const subj = note.subject_id ? subjectMap.get(note.subject_id) : undefined;
              const formulas = parseFormulas(note.formulas);
              return (
                <Card key={note.id} className="flex flex-col justify-between space-y-3">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {subj && <Badge variant="primary">{subj.code}</Badge>}
                        {note.is_important && <Badge variant="warning">Quan trọng</Badge>}
                        {note.is_wrong_question_note && <Badge variant="danger">Câu sai</Badge>}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleToggleImportant(note)}
                        aria-label="Đánh dấu quan trọng"
                        className={
                          note.is_important
                            ? 'text-amber-500'
                            : 'text-[var(--text-secondary)] hover:text-amber-500'
                        }
                      >
                        <Star
                          className="h-4 w-4"
                          fill={note.is_important ? 'currentColor' : 'none'}
                        />
                      </button>
                    </div>

                    <h3 className="text-base font-semibold text-[var(--text-primary)] line-clamp-2">
                      {note.title}
                    </h3>

                    {note.content_markdown && (
                      <div className="max-h-28 overflow-hidden text-xs text-[var(--text-secondary)]">
                        <MarkdownRenderer content={note.content_markdown} />
                      </div>
                    )}

                    {formulas.length > 0 && (
                      <div className="rounded-lg bg-[var(--bg-muted)]/50 p-2">
                        <MathRenderer formula={formulas[0]} />
                        {formulas.length > 1 && (
                          <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                            +{formulas.length - 1} công thức khác
                          </p>
                        )}
                      </div>
                    )}

                    {note.attachment_paths.length > 0 && (
                      <div className="flex gap-1.5 overflow-x-auto pt-1">
                        {note.attachment_paths.slice(0, 3).map((path) =>
                          signedAttachments[path] ? (
                            <img
                              key={path}
                              src={signedAttachments[path]}
                              alt="Ảnh đính kèm"
                              className="h-14 w-20 rounded-md object-cover border border-[var(--border-default)]"
                            />
                          ) : null
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--border-default)] pt-2.5">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      {formatDateTimeVi(note.updated_at)}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                        onClick={() => openEdit(note)}
                      >
                        Sửa
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Xóa ghi chú"
                        onClick={() => setDeleteTarget(note)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[var(--color-danger)]" />
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={notes.length}
            onPageChange={setPage}
          />
        </>
      )}

      <NoteEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        note={editingNote}
        defaultSubjectId={subjectId}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={noteMut.remove.isPending}
        title="Xóa ghi chú cá nhân?"
        description={`Bạn có chắc muốn xóa ghi chú "${deleteTarget?.title ?? ''}"?`}
        confirmLabel="Xóa ghi chú"
      />
    </div>
  );
}
