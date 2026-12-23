import { useState } from 'react';
import { Clock, Flame, History, Maximize2, Timer } from 'lucide-react';
import {
  CountdownPanel,
  FullscreenFocusOverlay,
  PomodoroPanel,
  SessionLogModal,
  StopwatchPanel,
} from '@/components/workspace';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
  Tabs,
} from '@/components/ui';
import { useTimer } from '@/contexts/TimerContext';
import { useSubjects } from '@/hooks/useSubjects';
import { useStudySessions, useStudyStreak } from '@/hooks/useWorkspace';
import {
  formatDateTimeVi,
  formatDurationMinutes,
  formatDurationSeconds,
} from '@/utils/formatters';

export function WorkspacePage() {
  const { timerState, configureMode } = useTimer();
  const [activeTab, setActiveTab] = useState<'pomodoro' | 'stopwatch' | 'countdown'>(
    timerState.mode
  );
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  const {
    data: sessions = [],
    isLoading: loadingSessions,
    isError: sessionsError,
    refetch: refetchSessions,
  } = useStudySessions(30);
  const { data: streak } = useStudyStreak();
  const { data: subjects = [] } = useSubjects();

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const handleTabChange = (next: string) => {
    const mode = next as 'pomodoro' | 'stopwatch' | 'countdown';
    setActiveTab(mode);
    if (timerState.status === 'idle' && timerState.mode !== mode) {
      void configureMode({ mode });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Không gian học tập tập trung
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Pomodoro, Bấm giờ & Đếm ngược tính theo timestamp thực — không sai lệch khi chuyển tab hay tắt màn hình.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Maximize2 className="h-4 w-4" />}
          onClick={() => setFullscreenOpen(true)}
        >
          Chế độ toàn màn hình
        </Button>
      </div>

      {/* Streak Quick Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Chuỗi học tập hiện tại</p>
            <p className="text-xl font-bold text-[var(--text-primary)]">
              {streak?.current_streak ?? 0} ngày
            </p>
          </div>
        </Card>
        <Card className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Tổng thời gian tích lũy</p>
            <p className="text-xl font-bold text-[var(--text-primary)]">
              {formatDurationMinutes(streak?.total_study_minutes ?? 0)}
            </p>
          </div>
        </Card>
        <Card className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
            <Timer className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Số phiên học đã lưu</p>
            <p className="text-xl font-bold text-[var(--text-primary)]">
              {sessions.length} phiên
            </p>
          </div>
        </Card>
      </div>

      {/* Timer Modes */}
      <div className="space-y-4">
        <Tabs
          activeTab={activeTab}
          onChange={handleTabChange}
          items={[
            { id: 'pomodoro', label: 'Pomodoro' },
            { id: 'stopwatch', label: 'Bấm giờ (Stopwatch)' },
            { id: 'countdown', label: 'Đếm ngược' },
          ]}
        />

        {activeTab === 'pomodoro' && (
          <PomodoroPanel onOpenSaveModal={() => setSaveModalOpen(true)} />
        )}
        {activeTab === 'stopwatch' && (
          <StopwatchPanel onOpenSaveModal={() => setSaveModalOpen(true)} />
        )}
        {activeTab === 'countdown' && (
          <CountdownPanel onOpenSaveModal={() => setSaveModalOpen(true)} />
        )}
      </div>

      {/* Study Session History */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-[var(--color-primary)]" />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Nhật ký các phiên học gần đây
          </h2>
        </div>

        {loadingSessions ? (
          <div className="space-y-2.5">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : sessionsError ? (
          <ErrorState onRetry={() => void refetchSessions()} />
        ) : sessions.length === 0 ? (
          <EmptyState
            title="Chưa có phiên học nào được lưu"
            description="Hoàn thành hoặc nhấn Lưu phiên học sau khi chạy đồng hồ để ghi lại tiến trình."
          />
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {sessions.map((s) => {
              const subject = s.subject_id ? subjectMap.get(s.subject_id) : null;
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="primary">{s.mode}</Badge>
                      {subject && (
                        <Badge variant="neutral">
                          {subject.code} — {subject.name}
                        </Badge>
                      )}
                      <span className="text-xs text-[var(--text-secondary)]">
                        {formatDateTimeVi(s.started_at)}
                      </span>
                    </div>
                    {s.goal_text && (
                      <p className="text-xs font-medium text-[var(--text-primary)]">
                        Mục tiêu: {s.goal_text}
                      </p>
                    )}
                    {s.post_session_note && (
                      <p className="text-xs text-[var(--text-secondary)]">
                        Ghi chú: {s.post_session_note}
                      </p>
                    )}
                  </div>
                  <span className="font-mono text-sm font-semibold text-[var(--color-primary)] shrink-0">
                    {formatDurationSeconds(s.duration_seconds)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <SessionLogModal
        open={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        onSaved={() => void refetchSessions()}
      />

      <FullscreenFocusOverlay
        open={fullscreenOpen}
        onClose={() => setFullscreenOpen(false)}
      />
    </div>
  );
}
