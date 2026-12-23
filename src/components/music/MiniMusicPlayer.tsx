import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Film,
  Headphones,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { useMusic } from '@/contexts/MusicContext';
import { useSignedUrl } from '@/hooks';
import { AmbientMixerPanel } from './AmbientMixerPanel';

function formatTrackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function MiniMusicPlayer() {
  const {
    tracks,
    currentTrack,
    coverUrlMap,
    isPlaying,
    isLoadingTrack,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffleEnabled,
    repeatMode,
    ambientMix,
    ambientSounds,
    audioOnlyVideoMode,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
  } = useMusic();

  const [minimized, setMinimized] = useState(false);
  const [ambientOpen, setAmbientOpen] = useState(false);

  const { data: signedCoverUrl } = useSignedUrl(
    'music-covers',
    currentTrack?.cover_path && !coverUrlMap[currentTrack.id]
      ? currentTrack.cover_path
      : null
  );

  const coverUrl = currentTrack
    ? coverUrlMap[currentTrack.id] || signedCoverUrl || null
    : null;

  const activeAmbientCount = ambientSounds.filter((s) => ambientMix[s.id]?.enabled).length;

  if (!currentTrack && tracks.length === 0 && ambientSounds.length === 0) {
    return null;
  }

  if (minimized) {
    return (
      <div className="fixed bottom-3 right-3 z-40 sm:bottom-4 sm:right-4">
        <div className="saltmoor-card flex items-center gap-2 px-3 py-2 shadow-lg">
          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? 'Tạm dừng nhạc' : 'Phát nhạc'}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
          >
            {isLoadingTrack ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px]" />
            )}
          </button>
          <div className="max-w-[140px] min-w-0">
            <p className="truncate text-xs font-medium text-[var(--text-primary)]">
              {currentTrack?.title ?? 'Thư viện nhạc'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            aria-label="Mở rộng trình phát nhạc"
            className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed bottom-3 left-3 right-3 z-40 sm:left-auto sm:bottom-4 sm:right-4 sm:w-[340px]">
      {ambientOpen && (
        <div className="saltmoor-card mb-2 p-3.5 shadow-xl">
          <AmbientMixerPanel />
        </div>
      )}

      <div className="saltmoor-card p-3 shadow-xl">
        {/* Track Header */}
        <div className="flex items-center gap-2.5">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={currentTrack?.title ?? 'Ảnh bìa'}
              className="h-10 w-10 shrink-0 rounded-lg object-cover border border-[var(--border-default)]"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary-light)] text-[var(--color-primary)]">
              <Headphones className="h-5 w-5" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {currentTrack?.title ?? 'Chưa chọn bài nhạc'}
              </p>
              {audioOnlyVideoMode && (
                <span
                  title="Đang phát chế độ chỉ âm thanh từ tệp video"
                  className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[var(--color-primary-light)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-primary)]"
                >
                  <Film className="h-2.5 w-2.5" />
                  Audio-only
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              {currentTrack?.artist || currentTrack?.genre || 'Nhấn Phát để bắt đầu'}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setAmbientOpen((prev) => !prev)}
              aria-label="Bộ trộn âm thanh nền"
              title="Âm thanh nền (Ambient)"
              className={`relative rounded-lg p-1.5 text-xs ${
                ambientOpen || activeAmbientCount > 0
                  ? 'bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
              }`}
            >
              <Waves className="h-3.5 w-3.5" />
              {activeAmbientCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[var(--color-primary)]" />
              )}
            </button>
            <Link
              to="/music"
              title="Mở Thư viện nhạc"
              aria-label="Mở Thư viện nhạc"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setMinimized(true)}
              aria-label="Thu gọn trình phát nhạc"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Seek Bar */}
        <div className="mt-2.5 flex items-center gap-2">
          <span className="w-8 text-[10px] tabular-nums text-[var(--text-secondary)]">
            {formatTrackTime(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(duration || currentTrack?.duration_seconds || 0, 1)}
            step={1}
            value={Math.min(
              currentTime,
              Math.max(duration || currentTrack?.duration_seconds || 0, 1)
            )}
            disabled={!currentTrack}
            aria-label="Tiến độ phát nhạc"
            onChange={(e) => seekTo(Number(e.target.value))}
            className="h-1 flex-1 cursor-pointer accent-[var(--color-primary)] disabled:cursor-not-allowed"
          />
          <span className="w-8 text-right text-[10px] tabular-nums text-[var(--text-secondary)]">
            {formatTrackTime(duration || currentTrack?.duration_seconds || 0)}
          </span>
        </div>

        {/* Controls */}
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Phát ngẫu nhiên"
              title={shuffleEnabled ? 'Đang bật trộn bài' : 'Bật trộn bài'}
              className={`rounded-lg p-1.5 ${
                shuffleEnabled
                  ? 'bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
              }`}
            >
              <Shuffle className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={cycleRepeatMode}
              aria-label="Chế độ lặp lại"
              title={
                repeatMode === 'one'
                  ? 'Lặp lại 1 bài'
                  : repeatMode === 'all'
                    ? 'Lặp lại danh sách'
                    : 'Không lặp lại'
              }
              className={`rounded-lg p-1.5 ${
                repeatMode !== 'off'
                  ? 'bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="h-3.5 w-3.5" />
              ) : (
                <Repeat className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void prevTrack()}
              aria-label="Bài trước"
              className="rounded-lg p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void togglePlay()}
              aria-label={isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
            >
              {isLoadingTrack ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4 translate-x-[1px]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void nextTrack()}
              aria-label="Bài tiếp theo"
              className="rounded-lg p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Bật tiếng' : 'Tắt tiếng'}
              className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              aria-label="Âm lượng"
              onChange={(e) => setVolume(Number(e.target.value))}
              className="h-1 w-14 cursor-pointer accent-[var(--color-primary)]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
