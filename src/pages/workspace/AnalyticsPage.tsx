import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, BarChart3, Clock, Flame, TrendingUp } from 'lucide-react';
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Select,
  Skeleton,
} from '@/components/ui';
import { useSubjects } from '@/hooks/useSubjects';
import { useStudyAnalytics } from '@/hooks/useWorkspace';
import { formatDurationMinutes } from '@/utils/formatters';

const CHART_COLORS = ['#168F78', '#22B095', '#0EA5E9', '#D97706', '#6366F1', '#EC4899'];

export function AnalyticsPage() {
  const [days, setDays] = useState<number>(14);
  const { data, isLoading, isError, refetch } = useStudyAnalytics(days);
  const { data: subjects = [] } = useSubjects();

  const subjectNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of subjects) {
      map.set(s.id, s.code);
    }
    map.set('general', 'Tự do');
    return map;
  }, [subjects]);

  const subjectData = useMemo(() => {
    return (data?.minutesBySubject ?? [])
      .filter((item) => item.minutes > 0)
      .map((item) => ({
        name: subjectNameMap.get(item.subjectId) ?? 'Khác',
        minutes: item.minutes,
      }));
  }, [data?.minutesBySubject, subjectNameMap]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState onRetry={() => void refetch()} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Thống kê & Phân tích học tập
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Theo dõi thời lượng học mỗi ngày, phân bổ môn học và xu hướng điểm thi của bạn.
          </p>
        </div>

        <div className="w-48">
          <Select
            value={String(days)}
            onChange={(e) => setDays(Number(e.target.value))}
            options={[
              { value: '7', label: '7 ngày gần nhất' },
              { value: '14', label: '14 ngày gần nhất' },
              { value: '30', label: '30 ngày gần nhất' },
            ]}
          />
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Tổng thời gian học</p>
            <p className="text-lg font-bold text-[var(--text-primary)]">
              {formatDurationMinutes(data.totalStudyMinutes)}
            </p>
          </div>
        </Card>

        <Card className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Streak hiện tại / Kỷ lục</p>
            <p className="text-lg font-bold text-[var(--text-primary)]">
              {data.currentStreak} / {data.longestStreak} ngày
            </p>
          </div>
        </Card>

        <Card className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Điểm thi trung bình</p>
            <p className="text-lg font-bold text-[var(--text-primary)]">
              {data.averageScore !== null ? `${data.averageScore.toFixed(2)} / 10` : '—'}
            </p>
          </div>
        </Card>

        <Card className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
            <Award className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Tỷ lệ đạt ({data.examsCompletedCount} bài)</p>
            <p className="text-lg font-bold text-[var(--text-primary)]">
              {data.passedRate !== null ? `${data.passedRate}%` : '—'}
            </p>
          </div>
        </Card>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <CardHeader
            title="Thời gian học theo ngày (phút)"
            subtitle={`Trong ${days} ngày gần nhất`}
            action={<BarChart3 className="h-5 w-5 text-[var(--color-primary)]" />}
          />
          {data.minutesByDay.every((d) => d.minutes === 0) ? (
            <EmptyState
              title="Chưa có dữ liệu phiên học"
              description="Hãy sử dụng đồng hồ học tập trong Workspace để ghi nhận thời gian."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.minutesByDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(v: string) => v.slice(5)}
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <Tooltip />
                  <Bar dataKey="minutes" name="Phút học" fill="#168F78" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <CardHeader
            title="Xu hướng điểm kiểm tra"
            subtitle="Các bài thi đã chấm điểm chính thức"
          />
          {data.scoresTrend.length === 0 ? (
            <EmptyState
              title="Chưa có điểm bài thi nào"
              description="Hoàn thành các bài luyện tập hoặc thi TP1/TP2/TP3/Cuối kỳ để xem biểu đồ."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.scoresTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(v: string) => (v ? v.slice(5) : '')}
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  />
                  <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="score"
                    name="Điểm"
                    stroke="#168F78"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Subject Breakdown */}
      <Card className="space-y-4">
        <CardHeader
          title="Phân bổ thời gian theo môn học"
          subtitle="Tổng hợp từ các phiên học đã lưu"
        />
        {subjectData.length === 0 ? (
          <EmptyState title="Chưa có phân bổ theo môn học" />
        ) : (
          <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-2">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={subjectData}
                    dataKey="minutes"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={88}
                    label
                  >
                    {subjectData.map((_, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={CHART_COLORS[index % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2">
              {subjectData.map((entry, idx) => (
                <div
                  key={entry.name}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-default)] px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                    />
                    <span className="font-medium text-[var(--text-primary)]">{entry.name}</span>
                  </div>
                  <span className="font-mono text-xs text-[var(--text-secondary)]">
                    {formatDurationMinutes(entry.minutes)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
