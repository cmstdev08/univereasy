import { useState } from 'react';
import { Calendar, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { ExamConfigModal } from '@/components/exam';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Select,
  TableSkeleton,
} from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { useExamMutations, useExams } from '@/hooks/useExams';
import { useSubjects } from '@/hooks/useSubjects';
import { formatDateTimeVi } from '@/utils/formatters';
import type { Exam, ExamArea } from '@/types/domain';

const AREA_LABELS: Record<ExamArea, string> = {
  tp1: 'TP1',
  tp2: 'TP2',
  tp3: 'TP3',
  final: 'Cuối kỳ',
};

export function ExamAdminPanel() {
  const { showToast } = useToast();
  const { data: subjects = [] } = useSubjects({ includeInactive: true });
  const [subjectFilter, setSubjectFilter] = useState('');
  const [areaFilter, setAreaFilter] = useState<ExamArea | 'all'>('all');

  const { data: exams = [], isLoading, isError, refetch } = useExams({
    subjectId: subjectFilter || undefined,
    examArea: areaFilter,
    includeUnpublished: true,
  });
  const examMut = useExamMutations();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Exam | null>(null);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 flex-1 min-w-[260px]">
          <Select
            value={subjectFilter}
            placeholder="Tất cả môn học"
            onChange={(e) => setSubjectFilter(e.target.value)}
            options={subjects.map((s) => ({
              value: s.id,
              label: `${s.code} — ${s.name}`,
            }))}
          />
          <Select
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value as ExamArea | 'all')}
            options={[
              { value: 'all', label: 'Tất cả khu vực (TP1/TP2/TP3/Cuối kỳ)' },
              { value: 'tp1', label: 'TP1' },
              { value: 'tp2', label: 'TP2' },
              { value: 'tp3', label: 'TP3' },
              { value: 'final', label: 'Kết thúc học phần' },
            ]}
          />
        </div>
        <Button
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => {
            setEditingExam(null);
            setModalOpen(true);
          }}
        >
          Tạo kỳ thi mới
        </Button>
      </Card>

      {isLoading ? (
        <TableSkeleton rows={5} cols={4} />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : exams.length === 0 ? (
        <EmptyState
          title="Chưa có đề thi nào"
          description="Tạo đề thi TP1, TP2, TP3 hoặc Kết thúc học phần với phạm vi chương tùy chỉnh."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {exams.map((ex) => {
            const subject = subjectMap.get(ex.subject_id);
            const chapterScopeCount = ex.chapter_ids?.length ?? 0;
            return (
              <Card key={ex.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="primary">{AREA_LABELS[ex.exam_area]}</Badge>
                      <Badge variant={ex.exam_mode === 'practice' ? 'info' : 'neutral'}>
                        {ex.exam_mode === 'practice' ? 'Luyện tập' : 'Thi chính thức'}
                      </Badge>
                      {!ex.is_published && <Badge variant="warning">Nháp / Ẩn</Badge>}
                    </div>
                    <h3 className="mt-1.5 truncate text-base font-semibold text-[var(--text-primary)]">
                      {ex.title}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {subject ? `${subject.code} — ${subject.name}` : 'Môn học'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingExam(ex);
                        setModalOpen(true);
                      }}
                      aria-label="Sửa đề thi"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteTarget(ex)}
                      aria-label="Xóa đề thi"
                    >
                      <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                  <span>{ex.question_count} câu</span>
                  <span>•</span>
                  <span>{ex.duration_minutes} phút</span>
                  <span>•</span>
                  <span>Đạt: {ex.passing_score}/10</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <Layers className="h-3.5 w-3.5" />
                    {chapterScopeCount === 0
                      ? 'Toàn bộ chương'
                      : `${chapterScopeCount} chương đã chọn`}
                  </span>
                </div>

                {(ex.open_at || ex.close_at) && (
                  <p className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>
                      Mở: {formatDateTimeVi(ex.open_at)} — Đóng: {formatDateTimeVi(ex.close_at)}
                    </span>
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <ExamConfigModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        exam={editingExam}
        defaultSubjectId={subjectFilter || undefined}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await examMut.remove.mutateAsync(deleteTarget.id);
          showToast({ title: 'Đã xóa đề thi', variant: 'success' });
          setDeleteTarget(null);
        }}
        title={`Xóa đề thi "${deleteTarget?.title}"?`}
        description="Lịch sử làm bài liên quan đến đề thi này cũng sẽ bị xóa."
        confirmLabel="Xóa đề thi"
        loading={examMut.remove.isPending}
      />
    </div>
  );
}
