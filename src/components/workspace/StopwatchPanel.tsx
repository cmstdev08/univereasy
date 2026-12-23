import { useState } from 'react';
import { Flag, Pause, Play, RotateCcw, Save } from 'lucide-react';
import { Button, Card, Input } from '@/components/ui';
import { useTimer } from '@/contexts/TimerContext';
import { formatCountdown } from '@/utils/formatters';

export interface StopwatchPanelProps {
  onOpenSaveModal: () => void;
}

export function StopwatchPanel({ onOpenSaveModal }: StopwatchPanelProps) {
  const { timerState, elapsedMs, start, pause, resume, reset, addLap, configureMode } =
    useTimer();
  const [lapLabel, setLapLabel] = useState('');

  const isActiveStopwatch = timerState.mode === 'stopwatch';
  const displayMs = isActiveStopwatch ? elapsedMs : 0;

  const handleToggle = async () => {
    if (!isActiveStopwatch) {
      await configureMode({ mode: 'stopwatch', targetMs: 0 });
      await start();
      return;
    }
    if (timerState.status === 'idle') {
      await start();
    } else if (timerState.status === 'running') {
      await pause();
    } else {
      await resume();
    }
  };

  const handleRecordLap = async () => {
    if (!isActiveStopwatch) return;
    await addLap(lapLabel.trim() || undefined);
    setLapLabel('');
  };

  return (
    <Card className="space-y-6">
      <div className="flex flex-col items-center py-4">
        <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Đồng hồ bấm giờ (dựa trên timestamp)
        </span>
        <div className="mt-2 font-mono text-5xl font-bold tracking-tight text-[var(--text-primary)] sm:text-6xl">
          {formatCountdown(displayMs)}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button
          size="lg"
          leftIcon={
            isActiveStopwatch && timerState.status === 'running' ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4" />
            )
          }
          onClick={() => void handleToggle()}
        >
          {!isActiveStopwatch || timerState.status === 'idle'
            ? 'Bắt đầu bấm giờ'
            : timerState.status === 'running'
              ? 'Tạm dừng'
              : 'Tiếp tục'}
        </Button>

        <Button
          variant="outline"
          size="lg"
          leftIcon={<Flag className="h-4 w-4" />}
          onClick={() => void handleRecordLap()}
          disabled={!isActiveStopwatch || timerState.status === 'idle'}
        >
          Ghi mốc (Lap)
        </Button>

        <Button
          variant="outline"
          size="lg"
          leftIcon={<RotateCcw className="h-4 w-4" />}
          onClick={() => void reset()}
          disabled={!isActiveStopwatch}
        >
          Đặt lại
        </Button>

        <Button
          variant="secondary"
          size="lg"
          leftIcon={<Save className="h-4 w-4" />}
          onClick={onOpenSaveModal}
          disabled={!isActiveStopwatch || displayMs < 1000}
        >
          Lưu phiên học
        </Button>
      </div>

      {/* Lap input & list */}
      <div className="rounded-xl border border-[var(--border-default)] p-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            placeholder="Tên mốc học tập (ví dụ: Xong phần 1 chương 2)..."
            value={lapLabel}
            onChange={(e) => setLapLabel(e.target.value)}
          />
          <Button
            variant="outline"
            onClick={() => void handleRecordLap()}
            disabled={!isActiveStopwatch || timerState.status === 'idle'}
            className="shrink-0"
          >
            Lưu mốc này
          </Button>
        </div>

        {isActiveStopwatch && timerState.laps.length > 0 ? (
          <div className="divide-y divide-[var(--border-default)] max-h-56 overflow-y-auto">
            {[...timerState.laps].reverse().map((lap, idx) => (
              <div
                key={lap.id}
                className="flex items-center justify-between py-2 text-sm"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold text-[var(--color-primary)]">
                    #{timerState.laps.length - idx}
                  </span>
                  <span className="truncate text-[var(--text-primary)]">{lap.label}</span>
                </div>
                <div className="flex items-center gap-4 font-mono text-xs shrink-0">
                  <span className="text-[var(--text-secondary)]">
                    +{formatCountdown(lap.splitMs)}
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {formatCountdown(lap.elapsedMs)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--text-secondary)]">
            Chưa có mốc thời gian nào được ghi nhận trong phiên này.
          </p>
        )}
      </div>
    </Card>
  );
}
