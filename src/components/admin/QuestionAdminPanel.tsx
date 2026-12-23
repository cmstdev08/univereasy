import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  QuestionEditorModal,
  QuestionImportExportModal,
} from '@/components/exam';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  Select,
  TableSkeleton,
} from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { useAdminMutations } from '@/hooks/useAdmin';
import { useDebounce } from '@/hooks/useDebounce';
import {
  useQuestionErrorReports,
  useQuestionMutations,
  useQuestions,
} from '@/hooks/useQuestions';
import { useSubjects } from '@/hooks/useSubjects';
import { findDuplicateQuestions } from '@/utils/duplicateDetector';
import type { Question, QuestionOption, QuestionStatus } from '@/types/domain';

export function QuestionAdminPanel() {
  const { showToast } = useToast();
  const { data: subjects = [] } = useSubjects({ includeInactive: true });
  const [subjectId, setSubjectId] = useState('');
  const [statusFilter, setStatusFilter] = useState<QuestionStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search, 300);

  const { data, isLoading, isError, refetch } = useQuestions({
    subjectId: subjectId || undefined,
    status: statusFilter,
    search: debouncedSearch || undefined,
    page,
    pageSize: 15,
  });

  const { data: errorReports = [] } = useQuestionErrorReports('open');
  const questionMut = useQuestionMutations();
  const adminMut = useAdminMutations();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);
  const [showDuplicateScan, setShowDuplicateScan] = useState(false);

  const questions = useMemo(() => data?.items ?? [], [data?.items]);
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / 15));

  const duplicatePairs = useMemo(() => {
    if (!showDuplicateScan || questions.length < 2) return [];
    const pairs: Array<{ a: Question; b: Question; similarity: number }> = [];
    for (let i = 0; i < questions.length; i += 1) {
      const current = questions[i];
      const remaining = questions.slice(i + 1).map((q) => ({
        id: q.id,
        stem: q.stem,
        options: Array.isArray(q.options) ? (q.options as unknown as QuestionOption[]) : [],
        content_hash: q.content_hash,
      }));
      const matches = findDuplicateQuestions(
        {
          stem: current.stem,
          options: Array.isArray(current.options)
            ? (current.options as unknown as QuestionOption[])
            : [],
        },
        remaining,
        0.85
      );
      for (const m of matches) {
        const target = questions.find((q) => q.id === m.questionId);
        if (target) {
          pairs.push({ a: current, b: target, similarity: m.similarity });
        }
      }
    }
    return pairs;
  }, [questions, showDuplicateScan]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkApproveAi = async () => {
    if (selectedIds.length === 0) return;
    try {
      const res = await adminMut.approveAiQuestions.mutateAsync(selectedIds);
      showToast({
        title: `Đã duyệt ${res.approvedCount} câu hỏi AI`,
        variant: 'success',
      });
      setSelectedIds([]);
    } catch (err) {
      showToast({
        title: 'Không thể duyệt câu hỏi AI',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleBulkArchive = async () => {
    if (selectedIds.length === 0) return;
    try {
      const res = await adminMut.archiveQuestions.mutateAsync(selectedIds);
      showToast({
        title: `Đã lưu trữ ${res.archivedCount} câu hỏi`,
        variant: 'success',
      });
      setSelectedIds([]);
    } catch (err) {
      showToast({
        title: 'Không thể lưu trữ câu hỏi',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleResolveReport = async (reportId: string, status: 'resolved' | 'dismissed') => {
    try {
      await questionMut.updateReportStatus.mutateAsync({ reportId, status });
      showToast({
        title: status === 'resolved' ? 'Đã đánh dấu đã xử lý' : 'Đã bỏ qua báo lỗi',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Lỗi cập nhật báo lỗi',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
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
            <Button
              size="sm"
              variant="outline"
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={() => setImportExportOpen(true)}
            >
              Nhập / Xuất CSV, JSON, Excel
            </Button>
            <Button
              size="sm"
              variant={showDuplicateScan ? 'primary' : 'outline'}
              leftIcon={<AlertTriangle className="h-4 w-4" />}
              onClick={() => setShowDuplicateScan((v) => !v)}
            >
              Quét trùng lặp ({duplicatePairs.length})
            </Button>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">Đã chọn {selectedIds.length}</Badge>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<CheckCircle2 className="h-4 w-4" />}
                loading={adminMut.approveAiQuestions.isPending}
                onClick={() => void handleBulkApproveAi()}
              >
                Duyệt câu hỏi AI
              </Button>
              <Button
                size="sm"
                variant="outline"
                leftIcon={<Archive className="h-4 w-4" />}
                loading={adminMut.archiveQuestions.isPending}
                onClick={() => void handleBulkArchive()}
              >
                Lưu trữ
              </Button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Input
            placeholder="Tìm theo nội dung câu hỏi..."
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
              setPage(1);
            }}
            options={subjects.map((s) => ({
              value: s.id,
              label: `${s.code} — ${s.name}`,
            }))}
          />
          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as QuestionStatus | 'all');
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'Tất cả trạng thái' },
              { value: 'pending_ai', label: 'Chờ duyệt (AI tạo)' },
              { value: 'approved', label: 'Đã duyệt' },
              { value: 'draft', label: 'Nháp' },
              { value: 'archived', label: 'Đã lưu trữ' },
            ]}
          />
        </div>
      </Card>

      {/* Duplicate scan results */}
      {showDuplicateScan && (
        <Card className="space-y-2 border-amber-300 dark:border-amber-800">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Kết quả quét trùng lặp trong trang hiện tại ({duplicatePairs.length} cặp)
          </p>
          {duplicatePairs.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Không phát hiện câu hỏi trùng lặp ở trang này.
            </p>
          ) : (
            <div className="space-y-2 text-xs">
              {duplicatePairs.map((pair, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-amber-200 bg-amber-50/50 p-2.5 dark:border-amber-900 dark:bg-amber-950/30"
                >
                  <p className="font-semibold text-amber-800 dark:text-amber-300">
                    Độ tương đồng {Math.round(pair.similarity * 100)}%
                  </p>
                  <p className="truncate">1. {pair.a.stem}</p>
                  <p className="truncate">2. {pair.b.stem}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Question table */}
      {isLoading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : questions.length === 0 ? (
        <EmptyState
          title="Không có câu hỏi nào"
          description="Thử thay đổi bộ lọc hoặc tạo/nhập thêm câu hỏi mới."
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-default)] bg-[var(--bg-muted)]/60 text-xs uppercase text-[var(--text-secondary)]">
                <tr>
                  <th className="p-3 w-10">
                    <input
                      type="checkbox"
                      checked={
                        questions.length > 0 &&
                        questions.every((q) => selectedIds.includes(q.id))
                      }
                      onChange={(e) =>
                        setSelectedIds(
                          e.target.checked ? questions.map((q) => q.id) : []
                        )
                      }
                      className="accent-[var(--color-primary)]"
                    />
                  </th>
                  <th className="p-3">Câu hỏi</th>
                  <th className="p-3">Loại / Độ khó</th>
                  <th className="p-3">Trạng thái</th>
                  <th className="p-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {questions.map((q) => (
                  <tr key={q.id} className="hover:bg-[var(--bg-muted)]/30">
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(q.id)}
                        onChange={() => toggleSelect(q.id)}
                        className="accent-[var(--color-primary)]"
                      />
                    </td>
                    <td className="p-3 max-w-md">
                      <p className="line-clamp-2 font-medium text-[var(--text-primary)]">
                        {q.stem}
                      </p>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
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
                      </div>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <Badge
                        variant={
                          q.status === 'approved'
                            ? 'success'
                            : q.status === 'pending_ai'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {q.status === 'pending_ai' && <Sparkles className="h-3 w-3" />}
                        {q.status}
                      </Badge>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {q.status === 'pending_ai' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              void adminMut.approveAiQuestions
                                .mutateAsync([q.id])
                                .then(() =>
                                  showToast({ title: 'Đã duyệt câu hỏi AI', variant: 'success' })
                                )
                            }
                          >
                            Duyệt
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingQuestion(q);
                            setEditorOpen(true);
                          }}
                          aria-label="Sửa câu hỏi"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeleteTarget(q)}
                          aria-label="Xóa câu hỏi"
                        >
                          <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="p-4 border-t border-[var(--border-default)]">
            <Pagination
              page={page}
              totalPages={totalPages}
              totalItems={data?.total}
              onPageChange={setPage}
            />
          </div>
        </Card>
      )}

      {/* Open Question Error Reports */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Báo lỗi câu hỏi từ sinh viên ({errorReports.length})
          </h3>
        </div>
        {errorReports.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            Không có báo lỗi nào đang chờ xử lý.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {errorReports.map((rep) => (
              <div
                key={rep.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-primary)]">{rep.reason}</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Mã câu hỏi: {rep.question_id}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleResolveReport(rep.id, 'resolved')}
                  >
                    Đã sửa
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleResolveReport(rep.id, 'dismissed')}
                  >
                    Bỏ qua
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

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
        exportSourceQuestions={questions}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await questionMut.remove.mutateAsync(deleteTarget.id);
          showToast({ title: 'Đã xóa câu hỏi', variant: 'success' });
          setDeleteTarget(null);
        }}
        title="Xóa câu hỏi này?"
        description="Câu hỏi và đáp án đi kèm sẽ bị xóa khỏi ngân hàng."
        confirmLabel="Xóa"
        loading={questionMut.remove.isPending}
      />
    </div>
  );
}
