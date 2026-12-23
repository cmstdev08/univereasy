import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, GraduationCap, Search } from 'lucide-react';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  Select,
  Skeleton,
} from '@/components/ui';
import { useDebounce, useSubjects } from '@/hooks';

const PAGE_SIZE = 12;

export function SubjectsPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search, 250);
  const { data: allSubjects = [] } = useSubjects();
  const {
    data: subjects = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useSubjects({
    category: category !== 'all' ? category : undefined,
    search: debouncedSearch || undefined,
  });

  const categories = useMemo(() => {
    const set = new Set(allSubjects.map((s) => s.category).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [allSubjects]);

  const totalPages = Math.max(1, Math.ceil(subjects.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedSubjects = subjects.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Môn học chuyên ngành
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Khám phá giáo trình, chương học, tài liệu, TP1/TP2/TP3/Cuối kỳ và ngân hàng câu hỏi của 17+ môn Kinh tế.
          </p>
        </div>
        <Badge variant="primary" size="md">
          <GraduationCap className="h-4 w-4" />
          {subjects.length} học phần
        </Badge>
      </div>

      {/* Search & Category Filter */}
      <Card>
        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <Input
              label="Tìm kiếm môn học"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
              placeholder="Nhập tên môn học hoặc mã học phần (VD: QTH, Kinh tế vi mô)..."
            />
          </div>
          <div className="sm:col-span-5">
            <Select
              label="Nhóm chuyên ngành"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'Tất cả chuyên ngành' },
                ...categories.map((cat) => ({ value: cat, label: cat })),
              ]}
            />
          </div>
        </div>
      </Card>

      {/* Grid */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-44 w-full" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Không thể tải danh sách môn học.'}
          onRetry={() => void refetch()}
        />
      ) : pagedSubjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="Không tìm thấy môn học phù hợp"
          description="Thử thay đổi từ khóa tìm kiếm hoặc chọn nhóm chuyên ngành khác."
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pagedSubjects.map((sub) => (
              <Link
                key={sub.id}
                to={`/subjects/${sub.id}`}
                className="group block focus:outline-none"
              >
                <Card hoverable className="flex h-full flex-col justify-between space-y-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="primary">{sub.code}</Badge>
                      <Badge variant="neutral">{sub.credits} tín chỉ</Badge>
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-[var(--text-primary)] group-hover:text-[var(--color-primary)]">
                        {sub.name}
                      </h3>
                      <p className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
                        {sub.category}
                      </p>
                    </div>
                    {sub.description && (
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)] line-clamp-2">
                        {sub.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--border-default)] pt-3 text-xs font-semibold text-[var(--color-primary)]">
                    <span>Vào học &amp; Ôn thi</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </Card>
              </Link>
            ))}
          </div>

          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={subjects.length}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
