import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

export interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems?: number;
  onPageChange: (nextPage: number) => void;
  className?: string;
}

export function Pagination({
  page,
  totalPages,
  totalItems,
  onPageChange,
  className = '',
}: PaginationProps) {
  if (totalPages <= 1 && (totalItems === undefined || totalItems === 0)) {
    return null;
  }

  const safeTotal = Math.max(1, totalPages);
  const safePage = Math.max(1, Math.min(page, safeTotal));

  const pages: number[] = [];
  const start = Math.max(1, safePage - 2);
  const end = Math.min(safeTotal, safePage + 2);
  for (let i = start; i <= end; i += 1) {
    pages.push(i);
  }

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 pt-2 ${className}`}
      aria-label="Phân trang"
    >
      <div className="text-xs text-[var(--text-secondary)]">
        Trang <span className="font-medium text-[var(--text-primary)]">{safePage}</span> / {safeTotal}
        {totalItems !== undefined && ` (${totalItems} mục)`}
      </div>
      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          aria-label="Trang trước"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        {start > 1 && (
          <>
            <Button
              variant={safePage === 1 ? 'primary' : 'outline'}
              size="sm"
              onClick={() => onPageChange(1)}
            >
              1
            </Button>
            {start > 2 && <span className="px-1 text-xs text-[var(--text-secondary)]">…</span>}
          </>
        )}

        {pages.map((p) => (
          <Button
            key={p}
            variant={p === safePage ? 'primary' : 'outline'}
            size="sm"
            onClick={() => onPageChange(p)}
          >
            {p}
          </Button>
        ))}

        {end < safeTotal && (
          <>
            {end < safeTotal - 1 && (
              <span className="px-1 text-xs text-[var(--text-secondary)]">…</span>
            )}
            <Button
              variant={safePage === safeTotal ? 'primary' : 'outline'}
              size="sm"
              onClick={() => onPageChange(safeTotal)}
            >
              {safeTotal}
            </Button>
          </>
        )}

        <Button
          variant="outline"
          size="sm"
          disabled={safePage >= safeTotal}
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Trang sau"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
