import { Minimize2, Music, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { useMusic } from '@/contexts/MusicContext';
import { useTimer } from '@/contexts/TimerContext';
import { formatCountdown } from '@/utils/formatters';

export interface FullscreenFocusOverlayProps {
  open: boolean;
  onClose: () => void;
}

export function FullscreenFocusOverlay({ open, onClose }: FullscreenFocusOverlayProps) {
  const { timerState, elapsedMs, remainingMs, goalText, start, pause, resume } = useTimer();
  const {
    currentTrack,
    isPlaying,
    togglePlay,
    ambientSounds,
    ambientMix,
    toggleAmbient,
    isMuted,
    toggleMute,
  } = useMusic();

  if (!open) return null;

  const displayMs = timerState.mode === 'stopwatch' ? elapsedMs : remainingMs;

  const handleToggleTimer = () => {
    if (timerState.status === 'idle') void start();
    else if (timerState.status === 'running') void pause();
    else void resume();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[var(--bg-app)] p-6 sm:p-10">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Badge variant="primary" size="md">
            Chế độ tập trung sâu
          </Badge>
          {goalText && (
            <span className="hidden text-sm text-[var(--text-secondary)] sm:inline">
              Mục tiêu: {goalText}
            </span>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<Minimize2 className="h-4 w-4" />}
          onClick={onClose}
        >
          Thoát tập trung
        </Button>
      </div>

      <div className="flex flex-col items-center justify-center text-center space-y-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
          {timerState.mode === 'pomodoro'
            ? timerState.phase === 'break'
              ? 'Pomodoro — Nghỉ ngắn'
              : 'Pomodoro — Tập trung'
            : timerState.mode === 'stopwatch'
              ? 'Bấm giờ tự do'
              : 'Đếm ngược'}
        </p>
        <div className="font-mono text-6xl font-bold tracking-tight text-[var(--text-primary)] sm:text-8xl">
          {formatCountdown(displayMs)}
        </div>
        <div className="flex items-center gap-3">
          <Button
            size="lg"
            leftIcon={
              timerState.status === 'running' ? (
                <Pause className="h-5 w-5" />
              ) : (
                <Play className="h-5 w-5" />
              )
            }
            onClick={handleToggleTimer}
          >
            {timerState.status === 'running'
              ? 'Tạm dừng'
              : timerState.status === 'paused'
                ? 'Tiếp tục'
                : 'Bắt đầu'}
          </Button>
        </div>
      </div>

      {/* Bottom quick music & ambient bar */}
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => void togglePlay()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
            aria-label={isPlaying ? 'Tạm dừng nhạc' : 'Phát nhạc'}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate text-sm font-medium text-[var(--text-primary)]">
              <Music className="h-3.5 w-3.5 text-[var(--color-primary)] shrink-0" />
              <span className="truncate">
                {currentTrack ? currentTrack.title : 'Chưa chọn bản nhạc'}
              </span>
            </p>
            <p className="truncate text-xs text-[var(--text-secondary)]">
              {currentTrack?.artist || currentTrack?.genre || 'Âm nhạc học tập'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleMute}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            aria-label={isMuted ? 'Bật tiếng' : 'Tắt tiếng'}
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {ambientSounds.slice(0, 4).map((sound) => {
            const active = Boolean(ambientMix[sound.id]?.enabled);
            return (
              <Button
                key={sound.id}
                size="sm"
                variant={active ? 'primary' : 'outline'}
                onClick={() => void toggleAmbient(sound.id)}
              >
                {sound.name}
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
