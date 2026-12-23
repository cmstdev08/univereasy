import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Disc3,
  GripVertical,
  ListMusic,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Textarea,
} from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useMusic } from '@/contexts/MusicContext';
import { useToast } from '@/contexts/ToastContext';
import { useMusicMutations, useMusicPlaylists } from '@/hooks/useMusic';
import { formatCountdown } from '@/utils/formatters';
import type { MusicTrack } from '@/types/domain';

export function MusicLibraryPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    tracks,
    ambientSounds,
    queue,
    currentTrack,
    currentPlaylistId,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffleEnabled,
    repeatMode,
    ambientMix,
    audioOnlyVideoMode,
    playTrack,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    setQueue,
    toggleAmbient,
    setAmbientVolume,
  } = useMusic();

  const { data: playlists = [] } = useMusicPlaylists();
  const musicMut = useMusicMutations();

  const [genreFilter, setGenreFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [createPlOpen, setCreatePlOpen] = useState(false);
  const [plName, setPlName] = useState('');
  const [plDesc, setPlDesc] = useState('');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const genres = useMemo(() => {
    const set = new Set(tracks.map((t) => t.genre).filter(Boolean));
    return ['all', ...Array.from(set)];
  }, [tracks]);

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tracks.filter((t) => {
      if (genreFilter !== 'all' && t.genre !== genreFilter) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !(t.artist ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [genreFilter, search, tracks]);

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === selectedPlaylistId) ?? null,
    [playlists, selectedPlaylistId]
  );

  const moveQueueItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= queue.length || fromIdx === toIdx) return;
    const next = [...queue];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setQueue(next, currentPlaylistId);
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !plName.trim()) return;
    try {
      const created = await musicMut.createPlaylist.mutateAsync({
        user_id: user.id,
        name: plName.trim(),
        description: plDesc.trim() || null,
        is_public: false,
      });
      setSelectedPlaylistId(created.id);
      setPlName('');
      setPlDesc('');
      setCreatePlOpen(false);
      showToast({ title: 'Đã tạo playlist cá nhân', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Không thể tạo playlist',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleAddTrackToSelectedPlaylist = async (track: MusicTrack) => {
    if (!activePlaylist) {
      showToast({
        title: 'Hãy chọn hoặc tạo playlist cá nhân trước',
        variant: 'info',
      });
      return;
    }
    try {
      await musicMut.addPlaylistItem.mutateAsync({
        playlistId: activePlaylist.id,
        trackId: track.id,
        position: activePlaylist.tracks.length,
      });
      showToast({
        title: `Đã thêm "${track.title}" vào "${activePlaylist.name}"`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Không thể thêm vào playlist',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Thư viện nhạc & Âm thanh tập trung
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Trình phát liên tục cấp ứng dụng — không ngắt nhạc khi chuyển trang, hỗ trợ video chỉ lấy âm thanh & mixer tiếng ồn nền.
          </p>
        </div>

        <Button
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => setCreatePlOpen(true)}
        >
          Tạo playlist cá nhân
        </Button>
      </div>

      {/* Now Playing Bar */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
              {audioOnlyVideoMode ? (
                <Video className="h-6 w-6" />
              ) : (
                <Disc3 className={`h-6 w-6 ${isPlaying ? 'animate-spin' : ''}`} />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-base font-semibold text-[var(--text-primary)]">
                  {currentTrack?.title ?? 'Chưa chọn bản nhạc'}
                </h2>
                {audioOnlyVideoMode && (
                  <Badge variant="info">Chế độ chỉ phát âm thanh</Badge>
                )}
              </div>
              <p className="truncate text-xs text-[var(--text-secondary)]">
                {currentTrack?.artist || currentTrack?.genre || 'Chọn một bài hát bên dưới để phát'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleShuffle}
              className={`rounded-lg p-2 ${
                shuffleEnabled
                  ? 'bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
              }`}
              aria-label="Phát ngẫu nhiên"
            >
              <Shuffle className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void prevTrack()}
              className="rounded-lg p-2 text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
              aria-label="Bài trước"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void togglePlay()}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
              aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => void nextTrack()}
              className="rounded-lg p-2 text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
              aria-label="Bài tiếp theo"
            >
              <SkipForward className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={cycleRepeatMode}
              className={`rounded-lg p-2 ${
                repeatMode !== 'off'
                  ? 'bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
              }`}
              aria-label="Chế độ lặp"
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="h-4 w-4" />
              ) : (
                <Repeat className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Seek & Volume */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 items-center">
          <div className="md:col-span-8 flex items-center gap-3">
            <span className="font-mono text-xs text-[var(--text-secondary)] w-12">
              {formatCountdown(currentTime * 1000)}
            </span>
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 100}
              value={Math.min(currentTime, duration > 0 ? duration : 100)}
              onChange={(e) => seekTo(Number(e.target.value))}
              className="w-full accent-[var(--color-primary)]"
            />
            <span className="font-mono text-xs text-[var(--text-secondary)] w-12 text-right">
              {formatCountdown(duration * 1000)}
            </span>
          </div>
          <div className="md:col-span-4 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-full accent-[var(--color-primary)]"
            />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Track Catalog & Playlists */}
        <div className="lg:col-span-8 space-y-6">
          {/* Playlists strip */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListMusic className="h-5 w-5 text-[var(--color-primary)]" />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Danh sách phát ({playlists.length})
                </h2>
              </div>
              {activePlaylist && activePlaylist.user_id === user?.id && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void musicMut.removePlaylist.mutateAsync(activePlaylist.id).then(() => {
                      setSelectedPlaylistId('');
                      showToast({ title: 'Đã xóa playlist', variant: 'success' });
                    })
                  }
                >
                  <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                </Button>
              )}
            </div>

            {playlists.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Chưa có playlist nào. Nhấn &quot;Tạo playlist cá nhân&quot; để lưu bộ nhạc riêng của bạn.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {playlists.map((pl) => {
                  const selected = pl.id === selectedPlaylistId;
                  return (
                    <Button
                      key={pl.id}
                      size="sm"
                      variant={selected ? 'primary' : 'outline'}
                      onClick={() => {
                        setSelectedPlaylistId(selected ? '' : pl.id);
                        if (!selected && pl.tracks.length > 0) {
                          void playTrack(pl.tracks[0], pl.tracks, pl.id);
                        }
                      }}
                    >
                      {pl.name} ({pl.tracks.length})
                      {pl.user_id === null && ' • Tuyển chọn'}
                    </Button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Tracks filter + list */}
          <Card className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                placeholder="Tìm tên bài hát hoặc nghệ sĩ..."
                leftIcon={<Search className="h-4 w-4" />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select
                value={genreFilter}
                onChange={(e) => setGenreFilter(e.target.value)}
                options={genres.map((g) => ({
                  value: g,
                  label: g === 'all' ? 'Tất cả thể loại' : g,
                }))}
              />
            </div>

            {filteredTracks.length === 0 ? (
              <EmptyState
                title="Kho nhạc chưa có bài phù hợp"
                description="Quản trị viên có thể tải lên tệp nhạc/video hoặc thêm Direct Media URL trong Quản trị -> Thư viện nhạc."
              />
            ) : (
              <div className="divide-y divide-[var(--border-default)]">
                {filteredTracks.map((track) => {
                  const isCurrent = currentTrack?.id === track.id;
                  return (
                    <div
                      key={track.id}
                      className={`flex flex-wrap items-center justify-between gap-3 py-2.5 px-2 rounded-lg ${
                        isCurrent ? 'bg-[var(--color-primary-light)]/50' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            isCurrent ? void togglePlay() : void playTrack(track, filteredTracks)
                          }
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary)] text-white"
                          aria-label={`Phát ${track.title}`}
                        >
                          {isCurrent && isPlaying ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {track.title}
                          </p>
                          <p className="truncate text-xs text-[var(--text-secondary)]">
                            {track.artist || 'Nghệ sĩ tự do'} • {track.genre}
                            {track.media_kind === 'video_audio_only' && ' • Audio-only Video'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {activePlaylist && activePlaylist.user_id === user?.id && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleAddTrackToSelectedPlaylist(track)}
                          >
                            + Vào playlist
                          </Button>
                        )}
                        <Badge variant="neutral">{track.genre}</Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Queue Drag-and-Drop & Ambient Sound Mixer */}
        <div className="lg:col-span-4 space-y-6">
          {/* Drag-and-drop / Reorder Queue */}
          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <Music className="h-5 w-5 text-[var(--color-primary)]" />
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Hàng đợi phát ({queue.length})
              </h3>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Kéo thả hoặc dùng nút mũi tên để sắp xếp thứ tự phát nhạc.
            </p>
            {queue.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">Hàng đợi đang trống.</p>
            ) : (
              <div className="divide-y divide-[var(--border-default)] max-h-64 overflow-y-auto">
                {queue.map((track, idx) => (
                  <div
                    key={`${track.id}-${idx}`}
                    draggable
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null) {
                        moveQueueItem(dragIndex, idx);
                        setDragIndex(null);
                      }
                    }}
                    className={`flex items-center justify-between gap-2 py-2 text-xs ${
                      currentTrack?.id === track.id
                        ? 'font-semibold text-[var(--color-primary)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0 cursor-grab">
                      <GripVertical className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />
                      <button
                        type="button"
                        onClick={() => void playTrack(track, queue, currentPlaylistId)}
                        className="truncate text-left hover:underline"
                      >
                        {track.title}
                      </button>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveQueueItem(idx, idx - 1)}
                        className="rounded p-1 hover:bg-[var(--bg-muted)] disabled:opacity-30"
                        aria-label="Lên"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === queue.length - 1}
                        onClick={() => moveQueueItem(idx, idx + 1)}
                        className="rounded p-1 hover:bg-[var(--bg-muted)] disabled:opacity-30"
                        aria-label="Xuống"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Ambient Mixer */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <Volume2 className="h-5 w-5 text-[var(--color-primary)]" />
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Mixer âm thanh nền (Ambient)
              </h3>
            </div>
            {ambientSounds.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Chưa có âm thanh nền nào được kích hoạt.
              </p>
            ) : (
              <div className="space-y-3">
                {ambientSounds.map((sound) => {
                  const mix = ambientMix[sound.id] ?? { volume: 0.5, enabled: false };
                  return (
                    <div
                      key={sound.id}
                      className="rounded-xl border border-[var(--border-default)] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-[var(--text-primary)]">
                            {sound.name}
                          </p>
                          <p className="text-xs text-[var(--text-secondary)]">{sound.category}</p>
                        </div>
                        <Button
                          size="sm"
                          variant={mix.enabled ? 'primary' : 'outline'}
                          onClick={() => void toggleAmbient(sound.id)}
                        >
                          {mix.enabled ? 'Đang bật' : 'Bật'}
                        </Button>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={mix.volume}
                        onChange={(e) => setAmbientVolume(sound.id, Number(e.target.value))}
                        className="w-full accent-[var(--color-primary)]"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={createPlOpen}
        onClose={() => setCreatePlOpen(false)}
        size="sm"
        title="Tạo playlist cá nhân"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreatePlOpen(false)}>
              Hủy
            </Button>
            <Button
              type="submit"
              form="user-playlist-form"
              loading={musicMut.createPlaylist.isPending}
            >
              Tạo ngay
            </Button>
          </>
        }
      >
        <form
          id="user-playlist-form"
          onSubmit={(e) => void handleCreatePlaylist(e)}
          className="space-y-3"
        >
          <Input
            label="Tên playlist"
            placeholder="Ví dụ: Ôn thi cuối kỳ đêm khuya"
            value={plName}
            onChange={(e) => setPlName(e.target.value)}
            required
          />
          <Textarea
            label="Mô tả (tùy chọn)"
            rows={2}
            value={plDesc}
            onChange={(e) => setPlDesc(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  );
}
