import { useState } from 'react';
import { Pause, Play, RotateCcw, Save } from 'lucide-react';
import { Button, Card, Input } from '@/components/ui';
import { useTimer } from '@/contexts/TimerContext';
import { formatCountdown } from '@/utils/formatters';

export interface CountdownPanelProps {
  onOpenSaveModal: () => void;
}

const QUICK_MINUTES = [15, 30, 45, 60, 90];

export function CountdownPanel({ onOpenSaveModal }: CountdownPanelProps) {
  const { timerState, remainingMs, start, pause, resume, reset, configureMode } = useTimer();
  const [minutesInput, setMinutesInput] = useState(30);

  const isActiveCountdown = timerState.mode === 'countdown';
  const displayMs = isActiveCountdown ? remainingMs : minutesInput * 60 * 1000;

  const applyMinutes = async (mins: number) => {
    const safe = Math.max(1, Math.min(360, mins));
    setMinutesInput(safe);
    await configureMode({
      mode: 'countdown',
      targetMs: safe * 60 * 1000,
    });
  };

  const handleToggle = async () => {
    if (!isActiveCountdown) {
      await configureMode({
        mode: 'countdown',
        targetMs: Math.max(1, minutesInput) * 60 * 1000,
      });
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

  return (
    <Card className="space-y-6">
      <div className="flex flex-col items-center py-4">
        <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Đếm ngược tùy chỉnh
        </span>
        <div className="mt-2 font-mono text-5xl font-bold tracking-tight text-[var(--text-primary)] sm:text-6xl">
          {formatCountdown(displayMs)}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button
          size="lg"
          leftIcon={
            isActiveCountdown && timerState.status === 'running' ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4" />
            )
          }
          onClick={() => void handleToggle()}
        >
          {!isActiveCountdown || timerState.status === 'idle'
            ? 'Bắt đầu đếm ngược'
            : timerState.status === 'running'
              ? 'Tạm dừng'
              : 'Tiếp tục'}
        </Button>

        <Button
          variant="outline"
          size="lg"
          leftIcon={<RotateCcw className="h-4 w-4" />}
          onClick={() => void reset()}
          disabled={!isActiveCountdown}
        >
          Đặt lại
        </Button>

        <Button
          variant="secondary"
          size="lg"
          leftIcon={<Save className="h-4 w-4" />}
          onClick={onOpenSaveModal}
          disabled={!isActiveCountdown}
        >
          Kết thúc & Lưu
        </Button>
      </div>

      <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/35 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {QUICK_MINUTES.map((mins) => (
            <Button
              key={mins}
              size="sm"
              variant={minutesInput === mins ? 'primary' : 'outline'}
              onClick={() => void applyMinutes(mins)}
            >
              {mins} phút
            </Button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <Input
            label="Thời lượng tùy chỉnh (phút)"
            type="number"
            min={1}
            max={360}
            value={minutesInput}
            onChange={(e) => setMinutesInput(Number(e.target.value))}
          />
          <Button
            variant="outline"
            onClick={() => void applyMinutes(minutesInput)}
            className="shrink-0"
          >
            Đặt thời gian
          </Button>
        </div>
      </div>
    </Card>
  );
}
