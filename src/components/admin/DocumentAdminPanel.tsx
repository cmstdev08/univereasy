import { useState } from 'react';
import { Eye, EyeOff, FileText, RefreshCw, Search, Trash2, Upload } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  TableSkeleton,
  Textarea,
} from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { useDebounce } from '@/hooks/useDebounce';
import { useDocumentMutations, useStudyDocuments } from '@/hooks/useDocuments';
import { useChapters, useSubjects } from '@/hooks/useSubjects';
import { formatDateVi, formatFileSize } from '@/utils/formatters';
import type { StudyDocument } from '@/types/domain';

export function DocumentAdminPanel() {
  const { showToast } = useToast();
  const { data: subjects = [] } = useSubjects({ includeInactive: true });
  const [subjectFilter, setSubjectFilter] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const { data: docs = [], isLoading, isError, refetch } = useStudyDocuments({
    subjectId: subjectFilter || undefined,
    search: debouncedSearch || undefined,
  });
  const docMut = useDocumentMutations();

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadSubjectId, setUploadSubjectId] = useState('');
  const [uploadChapterId, setUploadChapterId] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudyDocument | null>(null);

  const effectiveUploadSubjectId = uploadSubjectId || subjects[0]?.id || '';
  const { data: chapters = [] } = useChapters(effectiveUploadSubjectId || undefined);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveUploadSubjectId || !uploadFile || !uploadTitle.trim()) {
      showToast({ title: 'Vui lòng chọn môn học, tiêu đề và tệp tài liệu', variant: 'warning' });
      return;
    }

    try {
      await docMut.upload.mutateAsync({
        file: uploadFile,
        subjectId: effectiveUploadSubjectId,
        chapterId: uploadChapterId || null,
        title: uploadTitle.trim(),
        description: uploadDesc.trim() || null,
        isPublic: true,
      });
      showToast({ title: 'Đã tải lên và trích xuất tài liệu thành công', variant: 'success' });
      setUploadOpen(false);
      setUploadTitle('');
      setUploadDesc('');
      setUploadFile(null);
    } catch (err) {
      showToast({
        title: 'Lỗi tải lên tài liệu',
        description: err instanceof Error ? err.message : 'Vui lòng kiểm tra định dạng tệp.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 flex-1 min-w-[260px]">
          <Input
            placeholder="Tìm tài liệu..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            value={subjectFilter}
            placeholder="Tất cả môn học"
            onChange={(e) => setSubjectFilter(e.target.value)}
            options={subjects.map((s) => ({
              value: s.id,
              label: `${s.code} — ${s.name}`,
            }))}
          />
        </div>
        <Button leftIcon={<Upload className="h-4 w-4" />} onClick={() => setUploadOpen(true)}>
          Tải tài liệu lên
        </Button>
      </Card>

      {isLoading ? (
        <TableSkeleton rows={5} cols={4} />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : docs.length === 0 ? (
        <EmptyState
          title="Chưa có tài liệu nào"
          description="Tải lên PDF, DOCX, PPTX, XLSX, TXT hoặc hình ảnh học tập."
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-default)] bg-[var(--bg-muted)]/60 text-xs uppercase text-[var(--text-secondary)]">
                <tr>
                  <th className="p-3">Tài liệu</th>
                  <th className="p-3">Định dạng & Dung lượng</th>
                  <th className="p-3">Hiển thị</th>
                  <th className="p-3">Ngày tải</th>
                  <th className="p-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {docs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-[var(--bg-muted)]/30">
                    <td className="p-3 max-w-md">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[var(--color-primary)] shrink-0" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[var(--text-primary)]">
                            {doc.title}
                          </p>
                          <p className="truncate text-xs text-[var(--text-secondary)]">
                            {doc.file_name}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <Badge variant="neutral">{doc.file_ext.toUpperCase()}</Badge>{' '}
                      <span className="text-xs text-[var(--text-secondary)]">
                        {formatFileSize(doc.file_size_bytes)}
                      </span>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <Badge variant={doc.is_public ? 'success' : 'warning'}>
                        {doc.is_public ? 'Công khai' : 'Riêng tư'}
                      </Badge>
                    </td>
                    <td className="p-3 whitespace-nowrap text-xs text-[var(--text-secondary)]">
                      {formatDateVi(doc.created_at)}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Trích xuất lại văn bản cho AI"
                          onClick={() =>
                            void docMut.reExtract
                              .mutateAsync(doc)
                              .then(() =>
                                showToast({ title: 'Đã trích xuất lại văn bản', variant: 'success' })
                              )
                          }
                        >
                          <RefreshCw className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          title={doc.is_public ? 'Chuyển sang riêng tư' : 'Công khai tài liệu'}
                          onClick={() =>
                            void docMut.update.mutateAsync({
                              id: doc.id,
                              payload: { is_public: !doc.is_public },
                            })
                          }
                        >
                          {doc.is_public ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeleteTarget(doc)}
                          aria-label="Xóa tài liệu"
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
        </Card>
      )}

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        size="md"
        title="Tải lên tài liệu học tập"
        footer={
          <>
            <Button variant="outline" onClick={() => setUploadOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" form="admin-doc-upload-form" loading={docMut.upload.isPending}>
              Tải lên
            </Button>
          </>
        }
      >
        <form id="admin-doc-upload-form" onSubmit={(e) => void handleUpload(e)} className="space-y-3">
          <Select
            label="Môn học"
            value={effectiveUploadSubjectId}
            onChange={(e) => {
              setUploadSubjectId(e.target.value);
              setUploadChapterId('');
            }}
            options={subjects.map((s) => ({
              value: s.id,
              label: `${s.code} — ${s.name}`,
            }))}
          />
          <Select
            label="Chương học (tùy chọn)"
            value={uploadChapterId}
            placeholder="Chung cả môn"
            onChange={(e) => setUploadChapterId(e.target.value)}
            options={chapters.map((c) => ({
              value: c.id,
              label: `Chương ${c.chapter_number}: ${c.title}`,
            }))}
          />
          <Input
            label="Tiêu đề tài liệu"
            value={uploadTitle}
            onChange={(e) => setUploadTitle(e.target.value)}
            required
          />
          <Textarea
            label="Mô tả"
            rows={2}
            value={uploadDesc}
            onChange={(e) => setUploadDesc(e.target.value)}
          />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
              Chọn tệp (PDF, DOCX, PPTX, XLSX, TXT, MD, PNG, JPG &lt;= 25MB)
            </label>
            <input
              type="file"
              accept=".pdf,.docx,.pptx,.xlsx,.txt,.md,.png,.jpg,.jpeg"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setUploadFile(file);
                if (file && !uploadTitle) {
                  setUploadTitle(file.name.replace(/\.[^/.]+$/, ''));
                }
              }}
              className="block w-full text-xs text-[var(--text-secondary)]"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await docMut.remove.mutateAsync(deleteTarget);
          showToast({ title: 'Đã xóa tài liệu', variant: 'success' });
          setDeleteTarget(null);
        }}
        title={`Xóa tài liệu "${deleteTarget?.title}"?`}
        description="Tệp lưu trữ trên Supabase Storage cũng sẽ bị xóa."
        confirmLabel="Xóa"
        loading={docMut.remove.isPending}
      />
    </div>
  );
}
