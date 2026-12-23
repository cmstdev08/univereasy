import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Download,
  Eye,
  FileText,
  Plus,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Pagination,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui';
import { DocumentViewerModal } from '@/components/learning';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  useChapters,
  useDebounce,
  useDocumentMutations,
  useStudyDocuments,
  useSubjects,
} from '@/hooks';
import type { DocumentFileExt } from '@/types/database';
import type { StudyDocument } from '@/types/domain';
import { formatDateVi, formatFileSize } from '@/utils/formatters';

const PAGE_SIZE = 12;

const FILE_EXT_OPTIONS: Array<{ value: DocumentFileExt | 'all'; label: string }> = [
  { value: 'all', label: 'Tất cả định dạng' },
  { value: 'pdf', label: 'PDF' },
  { value: 'docx', label: 'DOCX' },
  { value: 'pptx', label: 'PPTX' },
  { value: 'xlsx', label: 'XLSX' },
  { value: 'md', label: 'Markdown (.md)' },
  { value: 'txt', label: 'Text (.txt)' },
  { value: 'png', label: 'PNG' },
  { value: 'jpg', label: 'JPG' },
];

export function DocumentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [fileExt, setFileExt] = useState<DocumentFileExt | 'all'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search, 300);

  const { data: subjects = [] } = useSubjects();
  const { data: chapters = [] } = useChapters(subjectId || undefined);
  const {
    data: documents = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useStudyDocuments({
    subjectId: subjectId || undefined,
    chapterId: chapterId || undefined,
    fileExt,
    search: debouncedSearch || undefined,
  });

  const docMut = useDocumentMutations();

  const [viewerDoc, setViewerDoc] = useState<StudyDocument | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StudyDocument | null>(null);

  // Upload form state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadSubjectId, setUploadSubjectId] = useState('');
  const [uploadChapterId, setUploadChapterId] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadPublic, setUploadPublic] = useState(true);

  const { data: uploadChapters = [] } = useChapters(uploadSubjectId || undefined);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  // Open ?doc=<id> if navigated from Global Search
  const targetDocId = searchParams.get('doc');
  useEffect(() => {
    if (!targetDocId || documents.length === 0) return;
    const found = documents.find((d) => d.id === targetDocId);
    if (found) {
      setViewerDoc(found);
      const next = new URLSearchParams(searchParams);
      next.delete('doc');
      setSearchParams(next, { replace: true });
    }
  }, [documents, searchParams, setSearchParams, targetDocId]);

  const totalPages = Math.max(1, Math.ceil(documents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedDocs = documents.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openUploadModal = () => {
    setUploadFile(null);
    setUploadSubjectId(subjectId || subjects[0]?.id || '');
    setUploadChapterId(chapterId || '');
    setUploadTitle('');
    setUploadDesc('');
    setUploadPublic(true);
    setUploadOpen(true);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setUploadFile(file);
    if (file && !uploadTitle.trim()) {
      setUploadTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!uploadFile || !uploadSubjectId || !uploadTitle.trim()) {
      showToast({
        title: 'Thiếu thông tin tải lên',
        description: 'Vui lòng chọn tệp tài liệu, môn học và nhập tiêu đề.',
        variant: 'warning',
      });
      return;
    }

    try {
      await docMut.upload.mutateAsync({
        file: uploadFile,
        subjectId: uploadSubjectId,
        chapterId: uploadChapterId || null,
        title: uploadTitle.trim(),
        description: uploadDesc.trim() || null,
        isPublic: uploadPublic,
      });
      showToast({
        title: 'Tải lên tài liệu thành công',
        description: 'Nội dung đã được trích xuất để hỗ trợ tìm kiếm và Chat AI.',
        variant: 'success',
      });
      setUploadOpen(false);
    } catch (err) {
      showToast({
        title: 'Không thể tải lên tài liệu',
        description: err instanceof Error ? err.message : 'Vui lòng kiểm tra định dạng và dung lượng tệp.',
        variant: 'error',
      });
    }
  };

  const handleDownload = async (doc: StudyDocument) => {
    try {
      const url = await docMut.downloadUrl.mutateAsync(doc);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.file_name;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    } catch (err) {
      showToast({
        title: 'Không thể tải xuống',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await docMut.remove.mutateAsync(deleteTarget);
      showToast({ title: 'Đã xóa tài liệu', variant: 'success' });
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        title: 'Không thể xóa tài liệu',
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
            Thư viện tài liệu học tập
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Lưu trữ và đọc trực tiếp PDF, DOCX, PPTX, XLSX, Markdown, hình ảnh kèm ghi chú trang &amp; Chat AI.
          </p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openUploadModal}>
          Tải lên tài liệu
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <Input
              label="Tìm kiếm"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
              placeholder="Tên tài liệu, mô tả, tên tệp..."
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
          <div className="md:col-span-3">
            <Select
              label="Chương"
              value={chapterId}
              disabled={!subjectId}
              onChange={(e) => {
                setChapterId(e.target.value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'Tất cả chương' },
                ...chapters.map((c) => ({
                  value: c.id,
                  label: `Chương ${c.chapter_number}: ${c.title}`,
                })),
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              label="Định dạng"
              value={fileExt}
              onChange={(e) => {
                setFileExt(e.target.value as DocumentFileExt | 'all');
                setPage(1);
              }}
              options={FILE_EXT_OPTIONS}
            />
          </div>
        </div>
      </Card>

      {/* Documents List */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-40 w-full" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Không thể tải danh sách tài liệu.'}
          onRetry={() => void refetch()}
        />
      ) : pagedDocs.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="Chưa có tài liệu nào phù hợp"
          description="Hãy tải lên slide bài giảng, đề cương hoặc tài liệu PDF để học và hỏi AI."
          action={
            <Button leftIcon={<UploadCloud className="h-4 w-4" />} onClick={openUploadModal}>
              Tải lên tài liệu đầu tiên
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pagedDocs.map((doc) => {
              const subj = subjectMap.get(doc.subject_id);
              const canDelete = doc.uploaded_by === user?.id || profile?.role === 'admin';
              return (
                <Card key={doc.id} className="flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="primary">{doc.file_ext.toUpperCase()}</Badge>
                        {subj && <Badge variant="neutral">{subj.code}</Badge>}
                      </div>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {formatFileSize(doc.file_size_bytes)}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-[var(--text-primary)] line-clamp-2">
                      {doc.title}
                    </h3>

                    {doc.description && (
                      <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                        {doc.description}
                      </p>
                    )}

                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Cập nhật: {formatDateVi(doc.updated_at)} • {doc.is_public ? 'Công khai' : 'Riêng tư'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-default)] pt-3">
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Eye className="h-3.5 w-3.5" />}
                        onClick={() => setViewerDoc(doc)}
                      >
                        Xem &amp; AI
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label="Tải xuống"
                        onClick={() => void handleDownload(doc)}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    {canDelete && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Xóa tài liệu"
                        onClick={() => setDeleteTarget(doc)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[var(--color-danger)]" />
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={documents.length}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Upload Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        size="md"
        title="Tải lên tài liệu mới"
        description="Hỗ trợ PDF, DOCX, PPTX, XLSX, TXT, MD, PNG, JPG (tối đa 25 MB)."
      >
        <form onSubmit={(e) => void handleUploadSubmit(e)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
              Chọn tệp tài liệu
            </label>
            <input
              type="file"
              accept=".pdf,.docx,.pptx,.xlsx,.txt,.md,.png,.jpg,.jpeg"
              onChange={handleFileChange}
              required
              className="saltmoor-input w-full px-3 py-2 text-xs"
            />
          </div>

          <Input
            label="Tiêu đề tài liệu"
            value={uploadTitle}
            onChange={(e) => setUploadTitle(e.target.value)}
            required
            placeholder="Ví dụ: Slide Chương 3 Quản trị học"
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Môn học"
              value={uploadSubjectId}
              onChange={(e) => {
                setUploadSubjectId(e.target.value);
                setUploadChapterId('');
              }}
              options={subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))}
            />
            <Select
              label="Chương (tùy chọn)"
              value={uploadChapterId}
              disabled={!uploadSubjectId}
              onChange={(e) => setUploadChapterId(e.target.value)}
              options={[
                { value: '', label: 'Tài liệu chung môn học' },
                ...uploadChapters.map((c) => ({
                  value: c.id,
                  label: `Chương ${c.chapter_number}: ${c.title}`,
                })),
              ]}
            />
          </div>

          <Textarea
            label="Mô tả ngắn (tùy chọn)"
            value={uploadDesc}
            onChange={(e) => setUploadDesc(e.target.value)}
            rows={2}
          />

          <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={uploadPublic}
              onChange={(e) => setUploadPublic(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-primary)]"
            />
            <span>Chia sẻ công khai cho sinh viên cùng môn</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setUploadOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" loading={docMut.upload.isPending}>
              Tải lên &amp; Xử lý
            </Button>
          </div>
        </form>
      </Modal>

      {/* Viewer Modal */}
      <DocumentViewerModal
        document={viewerDoc}
        open={Boolean(viewerDoc)}
        onClose={() => setViewerDoc(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={docMut.remove.isPending}
        title="Xóa tài liệu?"
        description={`Tài liệu "${deleteTarget?.title ?? ''}" sẽ bị xóa khỏi hệ thống lưu trữ.`}
        confirmLabel="Xóa tài liệu"
      />
    </div>
  );
}
