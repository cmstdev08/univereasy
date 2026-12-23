import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  Clock,
  Flame,
  GraduationCap,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Skeleton,
} from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import {
  useAiAssistant,
  useExams,
  usePlannerEvents,
  useStudyAnalytics,
  useStudyGoals,
  useStudySessions,
  useStudyStreak,
  useSubjects,
} from '@/hooks';
import { AiServiceError, type AiStudySuggestionsResult } from '@/services/aiService';
import {
  formatCountdown,
  formatDateTimeVi,
  formatDurationMinutes,
  formatScore,
} from '@/utils/formatters';

const EXAM_AREA_LABELS: Record<string, string> = {
  tp1: 'TP1',
  tp2: 'TP2',
  tp3: 'TP3',
  final: 'Cuối kỳ',
};

export function DashboardPage() {
  const { profile } = useAuth();
  const { data: subjects = [], isLoading: subjectsLoading } = useSubjects();
  const { data: exams = [], isLoading: examsLoading } = useExams();
  const { data: sessions = [], isLoading: sessionsLoading } = useStudySessions(10);
  const { data: goals = [], isLoading: goalsLoading } = useStudyGoals();
  const { data: plannerEvents = [] } = usePlannerEvents();
  const { data: streak } = useStudyStreak();
  const { data: analytics } = useStudyAnalytics(14);
  const ai = useAiAssistant();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [aiResult, setAiResult] = useState<AiStudySuggestionsResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Live 1s countdown ticker for upcoming exams
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  // Continue Learning: recent subjects from sessions + fallback top active subjects
  const continueSubjects = useMemo(() => {
    const seen = new Set<string>();
    const recent: typeof subjects = [];
    for (const s of sessions) {
      if (s.subject_id && !seen.has(s.subject_id)) {
        const found = subjectMap.get(s.subject_id);
        if (found) {
          seen.add(s.subject_id);
          recent.push(found);
        }
      }
      if (recent.length >= 4) break;
    }
    for (const sub of subjects) {
      if (recent.length >= 4) break;
      if (!seen.has(sub.id)) {
        seen.add(sub.id);
        recent.push(sub);
      }
    }
    return recent;
  }, [sessions, subjectMap, subjects]);

  // Upcoming Exams with countdown (from exams with open_at/close_at or planner exam events)
  const upcomingItems = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      areaLabel: string;
      subjectName: string;
      targetTimeMs: number;
      targetDateIso: string;
      linkPath: string;
      countdownLabel: string;
    }> = [];

    for (const ex of exams) {
      const targetIso = ex.close_at || ex.open_at;
      if (!targetIso) continue;
      const targetMs = new Date(targetIso).getTime();
      if (!Number.isFinite(targetMs) || targetMs <= nowMs) continue;
      const subj = subjectMap.get(ex.subject_id);
      items.push({
        id: `exam-${ex.id}`,
        title: ex.title,
        areaLabel: EXAM_AREA_LABELS[ex.exam_area] ?? ex.exam_area.toUpperCase(),
        subjectName: subj ? `${subj.code} — ${subj.name}` : 'Học phần',
        targetTimeMs: targetMs,
        targetDateIso: targetIso,
        linkPath: `/subjects/${ex.subject_id}`,
        countdownLabel: ex.open_at && new Date(ex.open_at).getTime() > nowMs ? 'Mở sau' : 'Đóng sau',
      });
    }

    for (const ev of plannerEvents) {
      if (ev.is_completed || ev.event_type !== 'exam') continue;
      const targetMs = new Date(ev.start_at).getTime();
      if (!Number.isFinite(targetMs) || targetMs <= nowMs) continue;
      const subj = ev.subject_id ? subjectMap.get(ev.subject_id) : undefined;
      items.push({
        id: `planner-${ev.id}`,
        title: ev.title,
        areaLabel: 'Lịch thi',
        subjectName: subj ? `${subj.code} — ${subj.name}` : 'Kế hoạch thi',
        targetTimeMs: targetMs,
        targetDateIso: ev.start_at,
        linkPath: ev.subject_id ? `/subjects/${ev.subject_id}` : '/planner',
        countdownLabel: 'Diễn ra sau',
      });
    }

    items.sort((a, b) => a.targetTimeMs - b.targetTimeMs);
    return items.slice(0, 4);
  }, [exams, nowMs, plannerEvents, subjectMap]);

  const handleLoadAiSuggestions = async () => {
    setAiError(null);
    try {
      const res = await ai.studySuggestions.mutateAsync(undefined);
      setAiResult(res);
    } catch (err) {
      if (err instanceof AiServiceError) {
        setAiError(err.message);
      } else {
        setAiError(err instanceof Error ? err.message : 'Không thể tải gợi ý AI lúc này.');
      }
    }
  };

  const activeGoals = goals.filter((g) => !g.is_completed).slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Xin chào, {profile?.full_name || 'Sinh viên'}
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Theo dõi tiến độ học tập, lịch ôn thi TP1/TP2/TP3/Cuối kỳ và mục tiêu cá nhân.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/workspace">
            <Button variant="outline" size="sm" leftIcon={<Clock className="h-4 w-4" />}>
              Vào Pomodoro
            </Button>
          </Link>
          <Link to="/exams">
            <Button size="sm" leftIcon={<GraduationCap className="h-4 w-4" />}>
              Trung tâm ôn thi
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-secondary)]">Chuỗi ngày học</p>
            <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {streak?.current_streak ?? 0} ngày
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Kỷ lục: {streak?.longest_streak ?? 0} ngày
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
            <Flame className="h-5 w-5" />
          </div>
        </Card>

        <Card className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-secondary)]">Tổng thời gian học</p>
            <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {formatDurationMinutes(streak?.total_study_minutes ?? 0)}
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              14 ngày qua: {analytics?.sessionsCount ?? 0} phiên
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
            <Clock className="h-5 w-5" />
          </div>
        </Card>

        <Card className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-secondary)]">Điểm trung bình thi</p>
            <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {formatScore(analytics?.averageScore ?? null)}
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Đã hoàn thành {analytics?.examsCompletedCount ?? 0} bài thi
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
            <TrendingUp className="h-5 w-5" />
          </div>
        </Card>

        <Card className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-secondary)]">Mục tiêu đang mở</p>
            <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {activeGoals.length}
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Hoàn thành: {goals.filter((g) => g.is_completed).length} mục tiêu
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
            <Target className="h-5 w-5" />
          </div>
        </Card>
      </div>

      {/* Main 2-column executive layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 7 cols */}
        <div className="space-y-6 lg:col-span-7">
          {/* Continue Learning */}
          <Card className="space-y-4">
            <CardHeader
              title="Tiếp tục học tập"
              subtitle="Các môn học gần đây và học phần trọng tâm"
              action={
                <Link
                  to="/subjects"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] hover:underline"
                >
                  Tất cả môn học <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />

            {subjectsLoading || sessionsLoading ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : continueSubjects.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="Chưa có môn học nào"
                description="Danh sách 17 môn học kinh tế sẽ hiển thị sau khi khởi tạo dữ liệu."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {continueSubjects.map((sub) => (
                  <Link
                    key={sub.id}
                    to={`/subjects/${sub.id}`}
                    className="group rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/30 p-4 transition-colors hover:border-[var(--color-primary)] hover:bg-[var(--bg-surface)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="primary">{sub.code}</Badge>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {sub.credits} tín chỉ
                      </span>
                    </div>
                    <h4 className="mt-2 truncate text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--color-primary)]">
                      {sub.name}
                    </h4>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                      {sub.category}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Study Goals + Streak Badge */}
          <Card className="space-y-4">
            <CardHeader
              title="Mục tiêu học tập &amp; Thành tích"
              subtitle="Theo dõi tiến độ mục tiêu ngày / tuần của bạn"
              action={
                <Link
                  to="/achievements"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] hover:underline"
                >
                  Chi tiết <Award className="h-3.5 w-3.5" />
                </Link>
              }
            />

            {goalsLoading ? (
              <Skeleton className="h-28 w-full" />
            ) : activeGoals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-default)] px-4 py-6 text-center">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Chưa có mục tiêu học tập nào đang chạy
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Thiết lập mục tiêu học tập hàng ngày hoặc cho kỳ thi sắp tới.
                </p>
                <Link to="/achievements" className="mt-3 inline-block">
                  <Button size="sm" variant="secondary">
                    Tạo mục tiêu ngay
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {activeGoals.map((g) => {
                  const pct = Math.min(
                    100,
                    Math.round((Number(g.current_value) / Math.max(1, Number(g.target_value))) * 100)
                  );
                  return (
                    <div
                      key={g.id}
                      className="rounded-xl border border-[var(--border-default)] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[var(--text-primary)]">
                          {g.title}
                        </span>
                        <Badge variant="neutral">
                          {g.current_value} / {g.target_value} {g.unit}
                        </Badge>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                        <div
                          className="h-full rounded-full bg-[var(--color-primary)]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right 5 cols */}
        <div className="space-y-6 lg:col-span-5">
          {/* Upcoming Exams with Live Countdown */}
          <Card className="space-y-4">
            <CardHeader
              title="Kỳ thi sắp tới"
              subtitle="Đếm ngược thời gian mở/đóng đề TP1, TP2, TP3, Cuối kỳ"
              action={
                <Link
                  to="/planner"
                  className="text-xs font-semibold text-[var(--color-primary)] hover:underline"
                >
                  Lịch học
                </Link>
              }
            />

            {examsLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : upcomingItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-default)] px-4 py-6 text-center space-y-2">
                <CalendarClock className="mx-auto h-6 w-6 text-[var(--text-secondary)]" />
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Các đề thi đang mở tự do
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Chưa có đề thi giới hạn thời gian đóng sắp tới. Bạn có thể vào ôn tập bất cứ lúc nào.
                </p>
                <Link to="/exams" className="inline-block pt-1">
                  <Button size="sm" variant="outline">
                    Khám phá đề thi
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingItems.map((item) => {
                  const diffMs = Math.max(0, item.targetTimeMs - nowMs);
                  const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
                  const remMs = diffMs % (24 * 60 * 60 * 1000);
                  return (
                    <Link
                      key={item.id}
                      to={item.linkPath}
                      className="block rounded-xl border border-[var(--border-default)] p-3.5 transition-colors hover:border-[var(--color-primary)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Badge variant="primary">{item.areaLabel}</Badge>
                          <p className="mt-1.5 truncate text-sm font-semibold text-[var(--text-primary)]">
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-[var(--text-secondary)]">
                            {item.subjectName}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="text-[10px] uppercase text-[var(--text-secondary)]">
                            {item.countdownLabel}
                          </span>
                          <p className="font-mono text-sm font-bold text-[var(--color-primary)]">
                            {days > 0 ? `${days}n ` : ''}
                            {formatCountdown(remMs)}
                          </p>
                          <p className="text-[10px] text-[var(--text-secondary)]">
                            {formatDateTimeVi(item.targetDateIso)}
                          </p>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </Card>

          {/* AI Study Suggestions */}
          <Card className="space-y-4">
            <CardHeader
              title="Gợi ý học tập từ AI"
              subtitle="Phân tích dựa trên lịch sử ôn tập &amp; kết quả thi của bạn"
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  loading={ai.studySuggestions.isPending}
                  leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                  onClick={() => void handleLoadAiSuggestions()}
                >
                  Phân tích
                </Button>
              }
            />

            {aiError && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                {aiError}
              </div>
            )}

            {aiResult ? (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                  {aiResult.focusSummary}
                </p>
                <div className="space-y-2">
                  {aiResult.recommendations.map((rec, idx) => (
                    <Link
                      key={idx}
                      to={rec.actionPath || '/subjects'}
                      className="block rounded-lg border border-[var(--border-default)] p-3 hover:border-[var(--color-primary)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          {rec.title}
                        </span>
                        <Badge
                          variant={
                            rec.priority === 'high'
                              ? 'danger'
                              : rec.priority === 'medium'
                                ? 'warning'
                                : 'neutral'
                          }
                        >
                          {rec.priority === 'high'
                            ? 'Ưu tiên'
                            : rec.priority === 'medium'
                              ? 'Nên học'
                              : 'Gợi ý'}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">{rec.reason}</p>
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-default)] px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
                Nhấn <strong>Phân tích</strong> để AI đề xuất lộ trình ôn tập phù hợp với điểm số và tiến độ hiện tại của bạn.
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
