import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  FileCheck2,
  Layers,
  Play,
  Plus,
  Sparkles,
} from 'lucide-react';
import { ExamConfigModal } from '@/components/exam';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Select,
  Skeleton,
  Tabs,
} from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useExamMutations, useExams, useUserExamAttempts } from '@/hooks/useExams';
import { useSubjects } from '@/hooks/useSubjects';
import {
  formatCountdown,
  formatDateTimeVi,
  formatScore,
} from '@/utils/formatters';
import type { Exam, ExamArea, ExamMode } from '@/types/domain';

const AREA_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'tp1', label: 'TP1' },
  { id: 'tp2', label: 'TP2' },
  { id: 'tp3', label: 'TP3' },
  { id: 'final', label: 'Kết thúc học phần' },
];

const AREA_LABELS: Record<ExamArea, string> = {
  tp1: 'TP1 — Thành phần 1',
  tp2: 'TP2 — Thành phần 2',
  tp3: 'TP3 — Thành phần 3',
  final: 'Kết thúc học phần',
};

export function ExamsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [subjectId, setSubjectId] = useState(searchParams.get('subjectId') ?? '');
  const [examArea, setExamArea] = useState<ExamArea | 'all'>(
    (searchParams.get('area') as ExamArea | 'all') || 'all'
  );
  const highlightedExamId = searchParams.get('exam') ?? '';
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [configModalOpen, setConfigModalOpen] = useState(false);

  const { data: subjects = [] } = useSubjects();
  const { data: exams = [], isLoading, isError, refetch } = useExams({
    subjectId: subjectId || undefined,
    examArea,
  });
  const { data: attempts = [] } = useUserExamAttempts();
  const { startAttempt } = useExamMutations();

  const isStaff = profile?.role === 'admin' || profile?.role === 'teacher';

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const attemptsByExam = useMemo(() => {
    const map = new Map<string, typeof attempts>();
    for (const a of attempts) {
      const list = map.get(a.exam_id) ?? [];
      list.push(a);
      map.set(a.exam_id, list);
    }
    return map;
  }, [attempts]);

  const handleFilterChange = (nextSubject: string, nextArea: ExamArea | 'all') => {
    setSubjectId(nextSubject);
    setExamArea(nextArea);
    const params = new URLSearchParams();
    if (nextSubject) params.set('subjectId', nextSubject);
    if (nextArea !== 'all') params.set('area', nextArea);
    setSearchParams(params, { replace: true });
  };

  const handleStartExam = async (exam: Exam, mode: ExamMode) => {
    try {
      const attempt = await startAttempt.mutateAsync({ examId: exam.id, mode });
      navigate(`/exams/${attempt.id}/take`);
    } catch (err) {
      showToast({
        title: 'Không thể bắt đầu bài làm',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Trung tâm ôn thi & Kiểm tra
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            4 khu vực ôn thi độc lập (TP1, TP2, TP3, Kết thúc học phần) với phạm vi chương linh hoạt và chấm điểm bảo mật phía server.
          </p>
        </div>
        {isStaff && (
          <Button
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => setConfigModalOpen(true)}
          >
            Tạo đề thi mới
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card className="space-y-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <Tabs
            items={AREA_TABS}
            activeTab={examArea}
            onChange={(id) => handleFilterChange(subjectId, id as ExamArea | 'all')}
          />
          <div className="w-full md:w-72">
            <Select
              value={subjectId}
              placeholder="Tất cả môn học"
              onChange={(e) => handleFilterChange(e.target.value, examArea)}
              options={subjects.map((s) => ({
                value: s.id,
                label: `${s.code} — ${s.name}`,
              }))}
            />
          </div>
        </div>
      </Card>

      {/* Exams Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="space-y-3">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-10 w-full" />
            </Card>
          ))}
        </div>
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : exams.length === 0 ? (
        <EmptyState
          title="Chưa có đề thi nào phù hợp"
          description="Thử chọn môn học khác hoặc chuyển sang tab TP1 / TP2 / TP3 / Kết thúc học phần."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {exams.map((exam) => {
            const subject = subjectMap.get(exam.subject_id);
            const examAttempts = attemptsByExam.get(exam.id) ?? [];
            const inProgressAttempt = examAttempts.find((a) => a.status === 'in_progress');
            const completedCount = examAttempts.filter((a) => a.status !== 'in_progress').length;
            const maxAttemptsReached =
              exam.max_attempts !== null && completedCount >= exam.max_attempts;

            const openMs = exam.open_at ? new Date(exam.open_at).getTime() : null;
            const closeMs = exam.close_at ? new Date(exam.close_at).getTime() : null;
            const notOpenedYet = openMs !== null && nowMs < openMs;
            const alreadyClosed = closeMs !== null && nowMs > closeMs;
            const chapterScopeCount = exam.chapter_ids?.length ?? 0;

            return (
              <Card
                key={exam.id}
                hoverable
                className={`flex flex-col justify-between space-y-4 ${
                  highlightedExamId === exam.id
                    ? 'ring-2 ring-[var(--color-primary)] border-[var(--color-primary)]'
                    : ''
                }`}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="primary">{AREA_LABELS[exam.exam_area]}</Badge>
                      <Badge variant={exam.exam_mode === 'practice' ? 'info' : 'neutral'}>
                        {exam.exam_mode === 'practice' ? 'Luyện tập' : 'Thi chính thức'}
                      </Badge>
                    </div>
                    {subject && <Badge variant="neutral">{subject.code}</Badge>}
                  </div>

                  <div>
                    <h2 className="text-base font-semibold text-[var(--text-primary)]">
                      {exam.title}
                    </h2>
                    {exam.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {exam.description}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-muted)]/50 p-3 text-xs text-[var(--text-secondary)]">
                    <span className="flex items-center gap-1.5">
                      <FileCheck2 className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                      {exam.question_count} câu hỏi
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                      {exam.duration_minutes} phút
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Award className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                      Đạt: {exam.passing_score}/10
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                      {chapterScopeCount === 0
                        ? 'Toàn bộ chương'
                        : `${chapterScopeCount} chương chọn lọc`}
                    </span>
                  </div>

                  {notOpenedYet && openMs && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                      Mở đề sau: <span className="font-mono font-semibold">{formatCountdown(openMs - nowMs)}</span> ({formatDateTimeVi(exam.open_at)})
                    </div>
                  )}
                  {!notOpenedYet && !alreadyClosed && closeMs && (
                    <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)]/40 px-3 py-2 text-xs text-[var(--text-secondary)]">
                      Đóng đề sau: <span className="font-mono font-semibold text-[var(--text-primary)]">{formatCountdown(closeMs - nowMs)}</span>
                    </div>
                  )}
                  {alreadyClosed && (
                    <Badge variant="danger">Đã hết hạn mở đề ({formatDateTimeVi(exam.close_at)})</Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-default)]">
                  <span className="text-xs text-[var(--text-secondary)]">
                    Đã làm: {completedCount}
                    {exam.max_attempts ? ` / ${exam.max_attempts} lần` : ' lần'}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {inProgressAttempt ? (
                      <Button
                        size="sm"
                        leftIcon={<Play className="h-3.5 w-3.5" />}
                        onClick={() => navigate(`/exams/${inProgressAttempt.id}/take`)}
                      >
                        Tiếp tục làm bài
                      </Button>
                    ) : (
                      <>
                        {exam.exam_mode === 'practice' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                            disabled={notOpenedYet || alreadyClosed || maxAttemptsReached || startAttempt.isPending}
                            onClick={() => void handleStartExam(exam, 'practice')}
                          >
                            Luyện tập
                          </Button>
                        )}
                        <Button
                          size="sm"
                          leftIcon={<Play className="h-3.5 w-3.5" />}
                          disabled={notOpenedYet || alreadyClosed || maxAttemptsReached || startAttempt.isPending}
                          onClick={() => void handleStartExam(exam, exam.exam_mode)}
                        >
                          {exam.exam_mode === 'practice' ? 'Bắt đầu ngay' : 'Vào phòng thi'}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Recent Attempts */}
      {attempts.length > 0 && (
        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Lịch sử làm bài gần đây
          </h2>
          <div className="divide-y divide-[var(--border-default)]">
            {attempts.slice(0, 8).map((attempt) => (
              <div
                key={attempt.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {attempt.exam?.title ?? 'Bài kiểm tra'}
                    </span>
                    <Badge variant={attempt.mode === 'practice' ? 'info' : 'neutral'}>
                      {attempt.mode === 'practice' ? 'Luyện tập' : 'Thi'}
                    </Badge>
                    {attempt.passed === true && (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" /> Đạt
                      </Badge>
                    )}
                    {attempt.passed === false && <Badge variant="danger">Chưa đạt</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Bắt đầu: {formatDateTimeVi(attempt.started_at)} • Trạng thái: {attempt.status}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-semibold text-[var(--color-primary)]">
                    {formatScore(attempt.score, attempt.max_score)}
                  </span>
                  {attempt.status === 'in_progress' ? (
                    <Button
                      size="sm"
                      onClick={() => navigate(`/exams/${attempt.id}/take`)}
                    >
                      Tiếp tục
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate(`/exams/${attempt.id}/review`)}
                    >
                      Xem chi tiết
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {isStaff && (
        <ExamConfigModal
          open={configModalOpen}
          onClose={() => setConfigModalOpen(false)}
          defaultSubjectId={subjectId || undefined}
          defaultExamArea={examArea === 'all' ? 'tp1' : examArea}
        />
      )}
    </div>
  );
}
