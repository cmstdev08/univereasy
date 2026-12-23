import { useEffect, useState } from 'react';
import { Coffee, Flame, Pause, Play, RotateCcw, Save } from 'lucide-react';
import { Badge, Button, Card, Input, Select } from '@/components/ui';
import { useTimer } from '@/contexts/TimerContext';
import { useChapters, useSubjects } from '@/hooks/useSubjects';
import { formatCountdown } from '@/utils/formatters';

export interface PomodoroPanelProps {
  onOpenSaveModal: () => void;
}

const PRESETS = [
  { id: '25-5', label: '25 / 5', focusMin: 25, breakMin: 5 },
  { id: '50-10', label: '50 / 10', focusMin: 50, breakMin: 10 },
  { id: '90-15', label: '90 / 15', focusMin: 90, breakMin: 15 },
];

export function PomodoroPanel({ onOpenSaveModal }: PomodoroPanelProps) {
  const {
    timerState,
    remainingMs,
    pomodoroFocusMs,
    pomodoroBreakMs,
    subjectId,
    chapterId,
    goalText,
    start,
    pause,
    resume,
    reset,
    configureMode,
    setStudyContext,
  } = useTimer();

  const { data: subjects = [] } = useSubjects();
  const { data: chapters = [] } = useChapters(subjectId || undefined);

  const [customFocusMin, setCustomFocusMin] = useState(
    Math.round(pomodoroFocusMs / 60000) || 25
  );
  const [customBreakMin, setCustomBreakMin] = useState(
    Math.round(pomodoroBreakMs / 60000) || 5
  );
  const [goalDraft, setGoalDraft] = useState(goalText);

  useEffect(() => {
    setGoalDraft(goalText);
  }, [goalText]);

  const isActivePomodoro = timerState.mode === 'pomodoro';
  const displayMs = isActivePomodoro ? remainingMs : pomodoroFocusMs;
  const currentTotalMs =
    isActivePomodoro && timerState.targetMs > 0 ? timerState.targetMs : pomodoroFocusMs;
  const progressPct =
    currentTotalMs > 0
      ? Math.min(100, Math.max(0, Math.round(((currentTotalMs - displayMs) / currentTotalMs) * 100)))
      : 0;

  const applyPreset = async (focusMin: number, breakMin: number) => {
    setCustomFocusMin(focusMin);
    setCustomBreakMin(breakMin);
    await configureMode({
      mode: 'pomodoro',
      phase: 'focus',
      pomodoroFocusMs: focusMin * 60 * 1000,
      pomodoroBreakMs: breakMin * 60 * 1000,
      targetMs: focusMin * 60 * 1000,
    });
  };

  const switchPhase = async (phase: 'focus' | 'break') => {
    await configureMode({
      mode: 'pomodoro',
      phase,
      targetMs: phase === 'focus' ? pomodoroFocusMs : pomodoroBreakMs,
    });
  };

  const handleStartOrResume = async () => {
    if (!isActivePomodoro) {
      await configureMode({
        mode: 'pomodoro',
        phase: 'focus',
        targetMs: pomodoroFocusMs,
      });
      await start();
      return;
    }
    if (timerState.status === 'idle') {
      await start();
    } else if (timerState.status === 'paused') {
      await resume();
    } else {
      await pause();
    }
  };

  return (
    <Card className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge variant={timerState.phase === 'break' ? 'info' : 'primary'} size="md">
            {timerState.phase === 'break' ? (
              <>
                <Coffee className="h-3.5 w-3.5" /> Giờ nghỉ ngắn
              </>
            ) : (
              <>
                <Flame className="h-3.5 w-3.5" /> Phiên tập trung
              </>
            )}
          </Badge>
          <span className="text-xs text-[var(--text-secondary)]">
            {Math.round(pomodoroFocusMs / 60000)}p học / {Math.round(pomodoroBreakMs / 60000)}p nghỉ
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant={timerState.phase === 'focus' ? 'primary' : 'outline'}
            onClick={() => void switchPhase('focus')}
          >
            Tập trung
          </Button>
          <Button
            size="sm"
            variant={timerState.phase === 'break' ? 'primary' : 'outline'}
            onClick={() => void switchPhase('break')}
          >
            Nghỉ ngơi
          </Button>
        </div>
      </div>

      {/* Timer Clock */}
      <div className="flex flex-col items-center py-4">
        <div className="font-mono text-5xl font-bold tracking-tight text-[var(--text-primary)] sm:text-6xl">
          {formatCountdown(displayMs)}
        </div>
        <div className="mt-4 h-2 w-full max-w-md overflow-hidden rounded-full bg-[var(--bg-muted)]">
          <div
            className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button
          size="lg"
          leftIcon={
            isActivePomodoro && timerState.status === 'running' ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4" />
            )
          }
          onClick={() => void handleStartOrResume()}
        >
          {!isActivePomodoro || timerState.status === 'idle'
            ? 'Bắt đầu tập trung'
            : timerState.status === 'running'
              ? 'Tạm dừng'
              : 'Tiếp tục'}
        </Button>

        <Button
          variant="outline"
          size="lg"
          leftIcon={<RotateCcw className="h-4 w-4" />}
          onClick={() => void reset()}
          disabled={!isActivePomodoro}
        >
          Đặt lại
        </Button>

        <Button
          variant="secondary"
          size="lg"
          leftIcon={<Save className="h-4 w-4" />}
          onClick={onOpenSaveModal}
          disabled={!isActivePomodoro}
        >
          Kết thúc & Lưu
        </Button>
      </div>

      {/* Presets & Custom */}
      <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/35 p-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          Cấu hình Pomodoro
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => {
            const active =
              Math.round(pomodoroFocusMs / 60000) === p.focusMin &&
              Math.round(pomodoroBreakMs / 60000) === p.breakMin;
            return (
              <Button
                key={p.id}
                size="sm"
                variant={active ? 'primary' : 'outline'}
                onClick={() => void applyPreset(p.focusMin, p.breakMin)}
              >
                {p.label} phút
              </Button>
            );
          })}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
          <Input
            label="Tùy chỉnh học (phút)"
            type="number"
            min={1}
            max={180}
            value={customFocusMin}
            onChange={(e) => setCustomFocusMin(Number(e.target.value))}
          />
          <Input
            label="Tùy chỉnh nghỉ (phút)"
            type="number"
            min={1}
            max={60}
            value={customBreakMin}
            onChange={(e) => setCustomBreakMin(Number(e.target.value))}
          />
          <div className="flex items-end">
            <Button
              variant="outline"
              fullWidth
              onClick={() =>
                void applyPreset(
                  Math.max(1, Math.min(180, customFocusMin || 25)),
                  Math.max(1, Math.min(60, customBreakMin || 5))
                )
              }
            >
              Áp dụng tùy chỉnh
            </Button>
          </div>
        </div>
      </div>

      {/* Subject / Chapter / Goal link */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Select
          label="Gắn môn học"
          value={subjectId ?? ''}
          placeholder="Học tự do"
          onChange={(e) =>
            void setStudyContext({
              subjectId: e.target.value || null,
              chapterId: null,
            })
          }
          options={subjects.map((s) => ({
            value: s.id,
            label: `${s.code} — ${s.name}`,
          }))}
        />
        <Select
          label="Gắn chương"
          value={chapterId ?? ''}
          placeholder="Toàn môn"
          disabled={!subjectId}
          onChange={(e) =>
            void setStudyContext({
              chapterId: e.target.value || null,
            })
          }
          options={chapters.map((c) => ({
            value: c.id,
            label: `Chương ${c.chapter_number}: ${c.title}`,
          }))}
        />
        <Input
          label="Mục tiêu phiên học"
          placeholder="Ví dụ: Hoàn thành 30 câu Chương 3..."
          value={goalDraft}
          onChange={(e) => setGoalDraft(e.target.value)}
          onBlur={() => void setStudyContext({ goalText: goalDraft })}
        />
      </div>
    </Card>
  );
}
