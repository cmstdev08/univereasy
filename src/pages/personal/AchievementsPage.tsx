import { useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  Plus,
  Target,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  Skeleton,
} from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import {
  useAchievementBadges,
  useStudyGoals,
  useStudyStreak,
  useSubjects,
  useUserBadges,
  useWorkspaceMutations,
} from '@/hooks';
import type { StudyGoal, StudyGoalType } from '@/types/domain';
import { formatDateVi, formatDurationMinutes } from '@/utils/formatters';

const GOAL_TYPE_LABELS: Record<StudyGoalType, string> = {
  daily: 'Mục tiêu ngày',
  weekly: 'Mục tiêu tuần',
  exam: 'Mục tiêu kỳ thi',
  custom: 'Tùy chỉnh',
};

export function AchievementsPage() {
  const { showToast } = useToast();

  const { data: streak, isLoading: streakLoading } = useStudyStreak();
  const {
    data: goals = [],
    isLoading: goalsLoading,
    isError: goalsError,
    error: goalsErrObj,
    refetch: refetchGoals,
  } = useStudyGoals();
  const { data: allBadges = [], isLoading: badgesLoading } = useAchievementBadges();
  const { data: userBadges = [] } = useUserBadges();
  const { data: subjects = [] } = useSubjects();
  const wsMut = useWorkspaceMutations();

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [deleteGoalTarget, setDeleteGoalTarget] = useState<StudyGoal | null>(null);

  const [goalTitle, setGoalTitle] = useState('');
  const [goalType, setGoalType] = useState<StudyGoalType>('daily');
  const [goalTarget, setGoalTarget] = useState('60');
  const [goalUnit, setGoalUnit] = useState('phút');
  const [goalSubjectId, setGoalSubjectId] = useState('');
  const [goalDueDate, setGoalDueDate] = useState('');

  const earnedMap = useMemo(
    () => new Map(userBadges.map((ub) => [ub.badge_id, ub])),
    [userBadges]
  );

  const handleCreateGoal = async (e: FormEvent) => {
    e.preventDefault();
    const numericTarget = Number(goalTarget);
    if (!goalTitle.trim() || !Number.isFinite(numericTarget) || numericTarget <= 0) {
      showToast({
        title: 'Thông tin mục tiêu chưa hợp lệ',
        description: 'Vui lòng nhập tên mục tiêu và giá trị mục tiêu lớn hơn 0.',
        variant: 'warning',
      });
      return;
    }

    try {
      await wsMut.createGoal.mutateAsync({
        title: goalTitle.trim(),
        goal_type: goalType,
        target_value: numericTarget,
        current_value: 0,
        unit: goalUnit.trim() || 'phút',
        subject_id: goalSubjectId || null,
        due_date: goalDueDate || null,
      });
      showToast({ title: 'Đã tạo mục tiêu học tập mới', variant: 'success' });
      setGoalModalOpen(false);
      setGoalTitle('');
    } catch (err) {
      showToast({
        title: 'Không thể tạo mục tiêu',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleToggleGoalComplete = async (goal: StudyGoal) => {
    try {
      const nextCompleted = !goal.is_completed;
      await wsMut.editGoal.mutateAsync({
        id: goal.id,
        payload: {
          is_completed: nextCompleted,
          current_value: nextCompleted ? goal.target_value : goal.current_value,
        },
      });
      showToast({
        title: nextCompleted ? 'Chúc mừng bạn đã hoàn thành mục tiêu!' : 'Đã mở lại mục tiêu',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Không thể cập nhật mục tiêu',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleIncrementProgress = async (goal: StudyGoal, delta: number) => {
    const nextVal = Math.max(0, Number(goal.current_value) + delta);
    const completed = nextVal >= Number(goal.target_value);
    try {
      await wsMut.editGoal.mutateAsync({
        id: goal.id,
        payload: {
          current_value: nextVal,
          is_completed: completed,
        },
      });
    } catch (err) {
      showToast({
        title: 'Lỗi cập nhật tiến độ',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleDeleteGoal = async () => {
    if (!deleteGoalTarget) return;
    try {
      await wsMut.removeGoal.mutateAsync(deleteGoalTarget.id);
      showToast({ title: 'Đã xóa mục tiêu', variant: 'success' });
      setDeleteGoalTarget(null);
    } catch (err) {
      showToast({
        title: 'Không thể xóa mục tiêu',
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
            Thành tích &amp; Mục tiêu cá nhân
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Theo dõi chuỗi ngày học liên tiếp, huy hiệu đạt được và mục tiêu học tập riêng tư của bạn.
          </p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setGoalModalOpen(true)}>
          Thêm mục tiêu mới
        </Button>
      </div>

      {/* Streak & Summary Cards */}
      {streakLoading ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Chuỗi ngày học hiện tại
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                {streak?.current_streak ?? 0} ngày
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Kỷ lục cá nhân: {streak?.longest_streak ?? 0} ngày
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <Flame className="h-6 w-6" />
            </div>
          </Card>

          <Card className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Tổng thời gian tích lũy
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                {formatDurationMinutes(streak?.total_study_minutes ?? 0)}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Học gần nhất: {formatDateVi(streak?.last_study_date)}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
              <Clock className="h-6 w-6" />
            </div>
          </Card>

          <Card className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Huy hiệu đã mở khóa
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                {userBadges.length} / {allBadges.length}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Không xếp hạng công khai — Tập trung tiến bộ bản thân
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
              <Trophy className="h-6 w-6" />
            </div>
          </Card>
        </div>
      )}

      {/* Personal Goals */}
      <Card className="space-y-4">
        <CardHeader
          title="Mục tiêu học tập (Ngày / Tuần / Kỳ thi)"
          subtitle="Cập nhật tiến độ trực tiếp và đánh dấu hoàn thành"
        />

        {goalsLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : goalsError ? (
          <ErrorState
            message={
              goalsErrObj instanceof Error ? goalsErrObj.message : 'Không thể tải mục tiêu.'
            }
            onRetry={() => void refetchGoals()}
          />
        ) : goals.length === 0 ? (
          <EmptyState
            icon={<Target className="h-6 w-6" />}
            title="Chưa có mục tiêu học tập nào"
            description="Tạo mục tiêu 60 phút mỗi ngày hoặc ôn tập 30 câu hỏi để duy trì kỷ luật."
            action={
              <Button size="sm" onClick={() => setGoalModalOpen(true)}>
                Tạo mục tiêu đầu tiên
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {goals.map((goal) => {
              const pct = Math.min(
                100,
                Math.round((Number(goal.current_value) / Math.max(1, Number(goal.target_value))) * 100)
              );
              return (
                <div
                  key={goal.id}
                  className={`rounded-xl border p-4 space-y-3 ${
                    goal.is_completed
                      ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20'
                      : 'border-[var(--border-default)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={goal.is_completed ? 'success' : 'primary'}>
                          {GOAL_TYPE_LABELS[goal.goal_type]}
                        </Badge>
                        {goal.due_date && (
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            Hạn: {formatDateVi(goal.due_date)}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                        {goal.title}
                      </h4>
                    </div>
                    <button
                      type="button"
                      aria-label="Xóa mục tiêu"
                      onClick={() => setDeleteGoalTarget(goal)}
                      className="text-[var(--text-secondary)] hover:text-[var(--color-danger)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">
                        {goal.current_value} / {goal.target_value} {goal.unit}
                      </span>
                      <span className="font-semibold text-[var(--color-primary)]">{pct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                      <div
                        className="h-full rounded-full bg-[var(--color-primary)] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleIncrementProgress(goal, 10)}
                      >
                        +10
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleIncrementProgress(goal, 1)}
                      >
                        +1
                      </Button>
                    </div>
                    <Button
                      size="sm"
                      variant={goal.is_completed ? 'outline' : 'secondary'}
                      leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => void handleToggleGoalComplete(goal)}
                    >
                      {goal.is_completed ? 'Đã hoàn thành' : 'Hoàn thành'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Badges */}
      <Card className="space-y-4">
        <CardHeader
          title="Huy hiệu thành tích"
          subtitle="Tự động mở khóa khi bạn duy trì chuỗi học, làm bài thi và tích lũy giờ học"
        />
        {badgesLoading ? (
          <Skeleton className="h-36 w-full" />
        ) : allBadges.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">Chưa có danh sách huy hiệu.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {allBadges.map((badge) => {
              const earned = earnedMap.get(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`rounded-xl border p-4 space-y-2 ${
                    earned
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]/30'
                      : 'border-[var(--border-default)] opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                        earned
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'bg-[var(--bg-muted)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {earned ? <Award className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                    </div>
                    <Badge variant={earned ? 'success' : 'neutral'}>
                      {earned ? 'Đã đạt' : 'Chưa mở'}
                    </Badge>
                  </div>
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                    {badge.name}
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)]">{badge.description}</p>
                  {earned && (
                    <p className="text-[11px] font-medium text-[var(--color-primary)]">
                      Đạt ngày {formatDateVi(earned.earned_at)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Create Goal Modal */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        size="md"
        title="Tạo mục tiêu học tập mới"
      >
        <form onSubmit={(e) => void handleCreateGoal(e)} className="space-y-3.5">
          <Input
            label="Tên mục tiêu"
            value={goalTitle}
            onChange={(e) => setGoalTitle(e.target.value)}
            required
            placeholder="Ví dụ: Học 60 phút mỗi ngày môn Quản trị học"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Loại mục tiêu"
              value={goalType}
              onChange={(e) => setGoalType(e.target.value as StudyGoalType)}
              options={[
                { value: 'daily', label: 'Hàng ngày' },
                { value: 'weekly', label: 'Hàng tuần' },
                { value: 'exam', label: 'Ôn thi TP / Cuối kỳ' },
                { value: 'custom', label: 'Tùy chỉnh' },
              ]}
            />
            <Select
              label="Môn học (tùy chọn)"
              value={goalSubjectId}
              onChange={(e) => setGoalSubjectId(e.target.value)}
              options={[
                { value: '', label: 'Tất cả môn học' },
                ...subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` })),
              ]}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Chỉ tiêu"
              type="number"
              min={1}
              value={goalTarget}
              onChange={(e) => setGoalTarget(e.target.value)}
              required
            />
            <Input
              label="Đơn vị"
              value={goalUnit}
              onChange={(e) => setGoalUnit(e.target.value)}
              placeholder="phút, câu, chương..."
            />
            <Input
              label="Hạn hoàn thành"
              type="date"
              value={goalDueDate}
              onChange={(e) => setGoalDueDate(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setGoalModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" loading={wsMut.createGoal.isPending}>
              Lưu mục tiêu
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteGoalTarget)}
        onClose={() => setDeleteGoalTarget(null)}
        onConfirm={handleDeleteGoal}
        loading={wsMut.removeGoal.isPending}
        title="Xóa mục tiêu học tập?"
        description={`Bạn có chắc muốn xóa mục tiêu "${deleteGoalTarget?.title ?? ''}"?`}
        confirmLabel="Xóa mục tiêu"
      />
    </div>
  );
}
