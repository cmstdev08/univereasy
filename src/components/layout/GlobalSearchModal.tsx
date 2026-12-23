import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  FileQuestion,
  FileText,
  GraduationCap,
  Layers,
  NotebookPen,
  Search,
  X,
} from 'lucide-react';
import { Badge, LoadingSpinner, Modal } from '@/components/ui';
import { useDebounce, useGlobalSearch } from '@/hooks';
import type { GlobalSearchResultItem } from '@/types/domain';

export interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

const TYPE_META: Record<
  GlobalSearchResultItem['type'],
  { label: string; icon: typeof BookOpen }
> = {
  subject: { label: 'Môn học', icon: BookOpen },
  chapter: { label: 'Chương học', icon: Layers },
  question: { label: 'Câu hỏi', icon: FileQuestion },
  document: { label: 'Tài liệu', icon: FileText },
  exam: { label: 'Đề thi', icon: GraduationCap },
  note: { label: 'Ghi chú', icon: NotebookPen },
};

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 300);

  const { data: results = [], isLoading, isError, error } = useGlobalSearch(debouncedQuery, 20);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
      return () => clearTimeout(timer);
    }
    setQuery('');
    return undefined;
  }, [open]);

  const handleSelect = (item: GlobalSearchResultItem) => {
    onClose();
    navigate(item.path || '/dashboard');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Tìm kiếm toàn hệ thống"
      description="Tìm nhanh môn học, chương học, câu hỏi, tài liệu, đề thi và ghi chú cá nhân."
    >
      <div className="space-y-4">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--text-secondary)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nhập từ khóa (tối thiểu 2 ký tự)... Ví dụ: Quản trị, ROE, Maslow, TP1"
            className="saltmoor-input h-11 w-full pl-9 pr-9 text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Xóa từ khóa"
              className="absolute right-2.5 rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {query.trim().length < 2 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-default)] px-4 py-8 text-center text-sm text-[var(--text-secondary)]">
            Nhập ít nhất 2 ký tự để bắt đầu tìm kiếm trên toàn bộ nền tảng ECON STUDY.
          </div>
        ) : isLoading ? (
          <div className="flex items-center justify-center py-10">
            <LoadingSpinner label="Đang tìm kiếm..." />
          </div>
        ) : isError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[var(--color-danger)] dark:border-red-900 dark:bg-red-950/40">
            {error instanceof Error ? error.message : 'Không thể thực hiện tìm kiếm.'}
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/40 px-4 py-8 text-center text-sm text-[var(--text-secondary)]">
            Không tìm thấy kết quả phù hợp cho &ldquo;{debouncedQuery}&rdquo;.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-default)] rounded-xl border border-[var(--border-default)] overflow-hidden">
            {results.map((item) => {
              const meta = TYPE_META[item.type] ?? TYPE_META.subject;
              const Icon = meta.icon;
              return (
                <li key={`${item.type}-${item.id}`}>
                  <button
                    type="button"
                    onClick={() => handleSelect(item)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-muted)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary-light)] text-[var(--color-primary)]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {item.title}
                        </p>
                        {item.subtitle && (
                          <p className="truncate text-xs text-[var(--text-secondary)]">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                    </div>
                    <Badge variant="neutral">{meta.label}</Badge>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
