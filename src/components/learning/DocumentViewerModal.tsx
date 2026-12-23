import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import {
  Bookmark,
  Bot,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  StickyNote,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Badge,
  Button,
  LoadingSpinner,
  MarkdownRenderer,
  Modal,
} from '@/components/ui';
import { DocumentChatPanel } from '@/components/ai';
import { useToast } from '@/contexts/ToastContext';
import {
  useDocumentBookmarks,
  useDocumentMutations,
  useDocumentNotes,
  useSignedUrl,
} from '@/hooks';
import { formatDateTimeVi, formatFileSize } from '@/utils/formatters';
import type { DocumentChunk, StudyDocument } from '@/types/domain';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
}

export interface DocumentViewerModalProps {
  document: StudyDocument | null;
  open: boolean;
  onClose: () => void;
}

function parseChunks(raw: unknown): DocumentChunk[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is DocumentChunk =>
      Boolean(item && typeof item === 'object' && 'text' in item && 'page_or_slide' in item)
  );
}

export function DocumentViewerModal({
  document: doc,
  open,
  onClose,
}: DocumentViewerModalProps) {
  const { showToast } = useToast();
  const docMut = useDocumentMutations();

  const { data: signedUrl, isLoading: urlLoading } = useSignedUrl(
    'study-materials',
    open && doc ? doc.storage_path : null
  );
  const { data: bookmarks = [] } = useDocumentBookmarks(open ? doc?.id : undefined);
  const { data: notes = [] } = useDocumentNotes(open ? doc?.id : undefined);

  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [pdfScale, setPdfScale] = useState(1.15);
  const [pdfRendering, setPdfRendering] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string>('');
  const [docxHtml, setDocxHtml] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);

  const [rightTab, setRightTab] = useState<'notes' | 'bookmarks' | 'ai'>('notes');
  const [noteInput, setNoteInput] = useState('');
  const [bookmarkLabel, setBookmarkLabel] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  const chunks = useMemo(() => parseChunks(doc?.extracted_chunks), [doc?.extracted_chunks]);

  useEffect(() => {
    setCurrentPage(1);
    setTotalPages(Math.max(1, chunks.length));
    setPdfError(null);
    setTextContent('');
    setDocxHtml('');
    pdfDocRef.current = null;
  }, [doc?.id, chunks.length]);

  // Load PDF document when signedUrl is ready
  useEffect(() => {
    if (!open || !doc || !signedUrl || doc.file_ext !== 'pdf') return;
    let cancelled = false;
    setPreviewLoading(true);
    setPdfError(null);

    const task = pdfjsLib.getDocument({ url: signedUrl });
    task.promise
      .then((pdf) => {
        if (cancelled) {
          void pdf.destroy();
          return;
        }
        pdfDocRef.current = pdf;
        setTotalPages(pdf.numPages);
        setCurrentPage(1);
      })
      .catch((err) => {
        if (!cancelled) {
          setPdfError(err instanceof Error ? err.message : 'Không thể hiển thị tệp PDF.');
        }
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
      if (pdfDocRef.current) {
        void pdfDocRef.current.destroy();
        pdfDocRef.current = null;
      }
    };
  }, [doc, open, signedUrl]);

  // Render active PDF page onto canvas
  useEffect(() => {
    if (!open || !doc || doc.file_ext !== 'pdf' || !pdfDocRef.current) return;
    const pdf = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    setPdfRendering(true);

    pdf
      .getPage(Math.max(1, Math.min(currentPage, pdf.numPages)))
      .then(async (page) => {
        if (cancelled) return;
        const viewport = page.getViewport({ scale: pdfScale });
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        await page.render({ canvasContext: ctx, viewport }).promise;
      })
      .catch(() => {
        if (!cancelled) {
          setPdfError('Không thể kết xuất trang PDF này.');
        }
      })
      .finally(() => {
        if (!cancelled) setPdfRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentPage, doc, open, pdfScale, totalPages]);

  // Load TXT / MD / DOCX preview from signedUrl
  useEffect(() => {
    if (!open || !doc || !signedUrl) return;
    if (!['txt', 'md', 'docx'].includes(doc.file_ext)) return;

    let cancelled = false;
    setPreviewLoading(true);

    fetch(signedUrl)
      .then(async (res) => {
        if (!res.ok) throw new Error('Không thể tải nội dung xem trước.');
        if (doc.file_ext === 'docx') {
          const buf = await res.arrayBuffer();
          const htmlRes = await mammoth.convertToHtml({ arrayBuffer: buf });
          if (!cancelled) setDocxHtml(htmlRes.value || '');
        } else {
          const txt = await res.text();
          if (!cancelled) setTextContent(txt);
        }
      })
      .catch(() => {
        // Fallback to extracted_text cleanly
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [doc, open, signedUrl]);

  if (!doc) return null;

  const handleDownload = async () => {
    try {
      const url = await docMut.downloadUrl.mutateAsync(doc);
      const a = window.document.createElement('a');
      a.href = url;
      a.download = doc.file_name;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    } catch (err) {
      showToast({
        title: 'Không thể tải tài liệu',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleSaveBookmark = async () => {
    try {
      await docMut.saveBookmark.mutateAsync({
        documentId: doc.id,
        pageNumber: currentPage,
        label: bookmarkLabel.trim() || `Trang ${currentPage}`,
      });
      setBookmarkLabel('');
      showToast({ title: `Đã đánh dấu trang ${currentPage}`, variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Lỗi lưu dấu trang',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    try {
      await docMut.addNote.mutateAsync({
        documentId: doc.id,
        pageNumber: currentPage,
        content: noteInput,
      });
      setNoteInput('');
      showToast({ title: 'Đã lưu ghi chú tài liệu', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Lỗi lưu ghi chú',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const renderPreviewBody = () => {
    if (urlLoading || previewLoading) {
      return (
        <div className="flex min-h-[360px] items-center justify-center">
          <LoadingSpinner label="Đang tải tài liệu bảo mật..." />
        </div>
      );
    }

    if (doc.file_ext === 'png' || doc.file_ext === 'jpg' || doc.file_ext === 'jpeg') {
      return signedUrl ? (
        <div className="flex justify-center overflow-auto rounded-lg bg-[var(--bg-muted)] p-3">
          <img
            src={signedUrl}
            alt={doc.title}
            className="max-h-[65vh] rounded-lg object-contain"
          />
        </div>
      ) : null;
    }

    if (doc.file_ext === 'pdf') {
      return (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)]/60 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="px-2 text-xs font-medium">
                Trang {currentPage} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPdfScale((s) => Math.max(0.7, +(s - 0.15).toFixed(2)))}
                aria-label="Thu nhỏ"
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <span className="text-xs text-[var(--text-secondary)] w-12 text-center">
                {Math.round(pdfScale * 100)}%
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPdfScale((s) => Math.min(2.2, +(s + 0.15).toFixed(2)))}
                aria-label="Phóng to"
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {pdfError ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="font-medium">{pdfError}</p>
              {chunks.length > 0 && (
                <div className="mt-3 space-y-2 max-h-72 overflow-y-auto text-xs text-[var(--text-primary)]">
                  {chunks.map((c) => (
                    <div key={c.page_or_slide} className="rounded bg-[var(--bg-surface)] p-2.5">
                      <p className="font-semibold text-[var(--color-primary)]">{c.label}</p>
                      <p className="mt-1 whitespace-pre-wrap">{c.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="relative flex justify-center overflow-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)] p-3 max-h-[62vh]">
              {pdfRendering && (
                <div className="absolute inset-0 flex items-center justify-center bg-[var(--bg-surface)]/50">
                  <LoadingSpinner size="sm" />
                </div>
              )}
              <canvas ref={canvasRef} className="max-w-full shadow-sm" />
            </div>
          )}
        </div>
      );
    }

    if (doc.file_ext === 'md' || doc.file_ext === 'txt') {
      const display = textContent || doc.extracted_text || 'Không có nội dung hiển thị.';
      return (
        <div className="max-h-[62vh] overflow-y-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
          {doc.file_ext === 'md' ? (
            <MarkdownRenderer content={display} />
          ) : (
            <pre className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-primary)]">
              {display}
            </pre>
          )}
        </div>
      );
    }

    if (doc.file_ext === 'docx' && docxHtml) {
      return (
        <div
          className="prose-econ max-h-[62vh] overflow-y-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 text-sm"
          dangerouslySetInnerHTML={{ __html: docxHtml }}
        />
      );
    }

    // PPTX / XLSX / fallback chunks view
    if (chunks.length > 0) {
      const activeChunk = chunks[Math.min(currentPage - 1, chunks.length - 1)];
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)]/60 px-3 py-2">
            <Button
              size="sm"
              variant="outline"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-xs font-medium">
              {activeChunk?.label ?? `Phần ${currentPage}`} ({currentPage} / {chunks.length})
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={currentPage >= chunks.length}
              onClick={() => setCurrentPage((p) => Math.min(chunks.length, p + 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="max-h-[58vh] overflow-y-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--text-primary)]">
              {activeChunk?.text}
            </pre>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-default)] py-12 text-center">
        <FileText className="mb-2 h-8 w-8 text-[var(--text-secondary)]" />
        <p className="text-sm font-medium text-[var(--text-primary)]">{doc.file_name}</p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Định dạng {doc.file_ext.toUpperCase()} — Nhấn Tải xuống để mở trực tiếp trên thiết bị.
        </p>
      </div>
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="full"
      title={
        <div className="flex flex-wrap items-center gap-2">
          <span>{doc.title}</span>
          <Badge variant="primary">{doc.file_ext.toUpperCase()}</Badge>
          <span className="text-xs font-normal text-[var(--text-secondary)]">
            {formatFileSize(doc.file_size_bytes)}
          </span>
        </div>
      }
      description={doc.description ?? doc.file_name}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Bookmark className="h-4 w-4" />}
            onClick={() => void handleSaveBookmark()}
            loading={docMut.saveBookmark.isPending}
          >
            Đánh dấu trang {currentPage}
          </Button>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => void handleDownload()}
              loading={docMut.downloadUrl.isPending}
            >
              Tải xuống
            </Button>
            <Button variant="outline" size="sm" onClick={onClose}>
              Đóng
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Preview */}
        <div className="lg:col-span-7">{renderPreviewBody()}</div>

        {/* Right: Notes / Bookmarks / AI Chat */}
        <div className="lg:col-span-5 flex flex-col space-y-3">
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/60 p-1">
            <button
              type="button"
              onClick={() => setRightTab('notes')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium ${
                rightTab === 'notes'
                  ? 'bg-[var(--bg-surface)] text-[var(--color-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <StickyNote className="h-3.5 w-3.5" />
              Ghi chú ({notes.length})
            </button>
            <button
              type="button"
              onClick={() => setRightTab('bookmarks')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium ${
                rightTab === 'bookmarks'
                  ? 'bg-[var(--bg-surface)] text-[var(--color-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Dấu trang ({bookmarks.length})
            </button>
            <button
              type="button"
              onClick={() => setRightTab('ai')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium ${
                rightTab === 'ai'
                  ? 'bg-[var(--bg-surface)] text-[var(--color-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              Chat AI
            </button>
          </div>

          {rightTab === 'notes' && (
            <div className="space-y-3">
              <form onSubmit={(e) => void handleAddNote(e)} className="space-y-2">
                <textarea
                  rows={3}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder={`Ghi chú cho trang ${currentPage}...`}
                  className="saltmoor-input w-full p-2.5 text-xs"
                />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    loading={docMut.addNote.isPending}
                    disabled={!noteInput.trim()}
                  >
                    Thêm ghi chú (Trang {currentPage})
                  </Button>
                </div>
              </form>

              <div className="max-h-72 space-y-2 overflow-y-auto">
                {notes.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
                    Chưa có ghi chú nào cho tài liệu này.
                  </p>
                ) : (
                  notes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg border border-[var(--border-default)] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (n.page_number) setCurrentPage(n.page_number);
                          }}
                          className="font-semibold text-[var(--color-primary)] hover:underline"
                        >
                          {n.page_number ? `Trang ${n.page_number}` : 'Chung'}
                        </button>
                        <button
                          type="button"
                          aria-label="Xóa ghi chú"
                          onClick={() =>
                            docMut.removeNote.mutate({ noteId: n.id, documentId: doc.id })
                          }
                          className="text-[var(--text-secondary)] hover:text-[var(--color-danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-[var(--text-primary)]">
                        {n.content}
                      </p>
                      <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                        {formatDateTimeVi(n.created_at)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {rightTab === 'bookmarks' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={bookmarkLabel}
                  onChange={(e) => setBookmarkLabel(e.target.value)}
                  placeholder={`Nhãn cho trang ${currentPage}...`}
                  className="saltmoor-input h-9 flex-1 px-3 text-xs"
                />
                <Button
                  size="sm"
                  onClick={() => void handleSaveBookmark()}
                  loading={docMut.saveBookmark.isPending}
                >
                  Lưu
                </Button>
              </div>
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {bookmarks.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
                    Chưa có dấu trang nào.
                  </p>
                ) : (
                  bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-default)] px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setCurrentPage(bm.page_number)}
                        className="flex items-center gap-2 text-left font-medium text-[var(--text-primary)] hover:text-[var(--color-primary)]"
                      >
                        <Bookmark className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                        <span>
                          Trang {bm.page_number}
                          {bm.label ? ` — ${bm.label}` : ''}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label="Xóa dấu trang"
                        onClick={() =>
                          docMut.removeBookmark.mutate({
                            bookmarkId: bm.id,
                            documentId: doc.id,
                          })
                        }
                        className="text-[var(--text-secondary)] hover:text-[var(--color-danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {rightTab === 'ai' && (
            <DocumentChatPanel
              documentId={doc.id}
              documentTitle={doc.title}
              hasExtractedContent={Boolean(doc.extracted_text || chunks.length > 0)}
              onJumpToPage={(pageNum) => setCurrentPage(pageNum)}
            />
          )}
        </div>
      </div>
    </Modal>
  );
}
