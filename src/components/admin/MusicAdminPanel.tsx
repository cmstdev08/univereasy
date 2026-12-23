import { useState } from 'react';
import {
  CheckCircle2,
  Disc3,
  Link2,
  ListMusic,
  Music,
  Plus,
  Trash2,
  Upload,
  Video,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
  Textarea,
} from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import {
  useAmbientSounds,
  useMusicMutations,
  useMusicPlaylists,
  useMusicTracks,
} from '@/hooks/useMusic';
import { formatDurationSeconds } from '@/utils/formatters';
import { classifyMediaUrl, type MediaProbeResult } from '@/utils/mediaValidator';
import type { AmbientSound, MusicTrack } from '@/types/domain';

const GENRE_OPTIONS = [
  'Lofi',
  'Piano',
  'Nhạc không lời',
  'Classical',
  'Jazz',
  'Ambient',
  'Khác',
];

export function MusicAdminPanel() {
  const { showToast } = useToast();
  const { data: tracks = [] } = useMusicTracks(true);
  const { data: ambientSounds = [] } = useAmbientSounds(true);
  const { data: playlists = [] } = useMusicPlaylists();
  const musicMut = useMusicMutations();

  // Single / Multi upload state
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadArtist, setUploadArtist] = useState('');
  const [uploadGenre, setUploadGenre] = useState('Lofi');

  // Direct URL state
  const [directUrl, setDirectUrl] = useState('');
  const [directTitle, setDirectTitle] = useState('');
  const [directArtist, setDirectArtist] = useState('');
  const [directGenre, setDirectGenre] = useState('Lofi');
  const [directCoverFile, setDirectCoverFile] = useState<File | null>(null);
  const [probeResult, setProbeResult] = useState<(MediaProbeResult & { normalizedUrl: string }) | null>(
    null
  );
  const [probeError, setProbeError] = useState<string | null>(null);

  // Ambient state
  const [ambientMode, setAmbientMode] = useState<'storage' | 'direct_url'>('storage');
  const [ambientName, setAmbientName] = useState('');
  const [ambientCategory, setAmbientCategory] = useState('Thiên nhiên');
  const [ambientFile, setAmbientFile] = useState<File | null>(null);
  const [ambientUrl, setAmbientUrl] = useState('');

  // Curated playlist modal
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [plName, setPlName] = useState('');
  const [plDesc, setPlDesc] = useState('');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState('');
  const [trackToAddId, setTrackToAddId] = useState('');

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<
    { type: 'track'; item: MusicTrack } | { type: 'ambient'; item: AmbientSound } | null
  >(null);

  const liveClassification = directUrl.trim() ? classifyMediaUrl(directUrl) : null;

  const handleProbeDirectUrl = async () => {
    setProbeResult(null);
    setProbeError(null);
    try {
      const res = await musicMut.probeUrl.mutateAsync(directUrl);
      setProbeResult(res);
      showToast({
        title: 'URL phát trực tiếp hợp lệ',
        description:
          res.mediaKind === 'video_audio_only'
            ? 'Phát hiện luồng Video — sẽ chạy ở chế độ chỉ phát âm thanh.'
            : 'Sẵn sàng phát qua HTML5 Audio.',
        variant: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể phát URL này.';
      setProbeError(msg);
      showToast({ title: 'Kiểm tra URL thất bại', description: msg, variant: 'error' });
    }
  };

  const handleUploadTracks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadFiles.length === 0) {
      showToast({ title: 'Vui lòng chọn ít nhất 1 tệp âm thanh hoặc video MOV/MP4', variant: 'warning' });
      return;
    }

    try {
      if (uploadFiles.length === 1) {
        await musicMut.uploadTrack.mutateAsync({
          file: uploadFiles[0],
          coverFile,
          title: uploadTitle.trim() || undefined,
          artist: uploadArtist.trim() || null,
          genre: uploadGenre,
        });
        showToast({ title: 'Đã tải lên bản nhạc mới', variant: 'success' });
      } else {
        const res = await musicMut.uploadBatch.mutateAsync({
          files: uploadFiles,
          genre: uploadGenre,
          artist: uploadArtist.trim() || null,
        });
        showToast({
          title: `Đã tải lên ${res.succeeded.length}/${uploadFiles.length} bản nhạc`,
          description:
            res.failed.length > 0
              ? `${res.failed.length} tệp lỗi: ${res.failed.map((f) => f.fileName).join(', ')}`
              : undefined,
          variant: res.failed.length > 0 ? 'warning' : 'success',
        });
      }
      setUploadFiles([]);
      setCoverFile(null);
      setUploadTitle('');
      setUploadArtist('');
    } catch (err) {
      showToast({
        title: 'Lỗi tải nhạc lên Storage',
        description: err instanceof Error ? err.message : 'Vui lòng kiểm tra định dạng tệp.',
        variant: 'error',
      });
    }
  };

  const handleAddDirectTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directUrl.trim() || !directTitle.trim()) {
      showToast({ title: 'Vui lòng nhập Direct Media URL và tên bài hát', variant: 'warning' });
      return;
    }
    try {
      await musicMut.addDirectTrack.mutateAsync({
        directUrl,
        title: directTitle,
        artist: directArtist.trim() || null,
        genre: directGenre,
        coverFile: directCoverFile,
      });
      showToast({ title: 'Đã thêm bản nhạc từ Direct Media URL', variant: 'success' });
      setDirectUrl('');
      setDirectTitle('');
      setDirectArtist('');
      setDirectCoverFile(null);
      setProbeResult(null);
      setProbeError(null);
    } catch (err) {
      showToast({
        title: 'Không thể thêm Direct Media URL',
        description: err instanceof Error ? err.message : 'Kiểm tra lại URL và khả năng phát.',
        variant: 'error',
      });
    }
  };

  const handleAddAmbient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ambientName.trim()) {
      showToast({ title: 'Vui lòng nhập tên âm thanh nền', variant: 'warning' });
      return;
    }
    try {
      if (ambientMode === 'storage') {
        if (!ambientFile) {
          showToast({ title: 'Vui lòng chọn tệp âm thanh nền', variant: 'warning' });
          return;
        }
        await musicMut.uploadAmbient.mutateAsync({
          file: ambientFile,
          name: ambientName,
          category: ambientCategory,
        });
      } else {
        await musicMut.addDirectAmbient.mutateAsync({
          directUrl: ambientUrl,
          name: ambientName,
          category: ambientCategory,
        });
      }
      showToast({ title: 'Đã thêm âm thanh nền (Ambient)', variant: 'success' });
      setAmbientName('');
      setAmbientFile(null);
      setAmbientUrl('');
    } catch (err) {
      showToast({
        title: 'Lỗi thêm âm thanh nền',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleCreateCuratedPlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plName.trim()) return;
    try {
      const created = await musicMut.createPlaylist.mutateAsync({
        user_id: null,
        name: plName.trim(),
        description: plDesc.trim() || null,
        is_public: true,
      });
      setSelectedPlaylistId(created.id);
      setPlName('');
      setPlDesc('');
      setPlaylistModalOpen(false);
      showToast({ title: 'Đã tạo playlist tuyển chọn công khai', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Không thể tạo playlist',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const curatedPlaylists = playlists.filter((p) => p.user_id === null);
  const activePlaylist =
    curatedPlaylists.find((p) => p.id === selectedPlaylistId) ?? curatedPlaylists[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Upload to Storage */}
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-[var(--color-primary)]" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Tải nhạc / Video MOV, MP4 lên Supabase Storage
            </h3>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Hỗ trợ MP3, WAV, OGG, FLAC, M4A và MP4/MOV (hệ thống tự động phát ở chế độ chỉ lấy âm thanh).
          </p>
          <form onSubmit={(e) => void handleUploadTracks(e)} className="space-y-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
                Chọn 1 hoặc nhiều tệp nhạc / video
              </label>
              <input
                type="file"
                multiple
                accept="audio/*,video/mp4,video/quicktime,video/webm,.mp3,.wav,.ogg,.flac,.m4a,.mp4,.mov,.webm"
                onChange={(e) => setUploadFiles(Array.from(e.target.files ?? []))}
                className="block w-full text-xs text-[var(--text-secondary)]"
              />
              {uploadFiles.length > 0 && (
                <p className="mt-1 text-xs text-[var(--color-primary)]">
                  Đã chọn {uploadFiles.length} tệp
                </p>
              )}
            </div>

            {uploadFiles.length <= 1 && (
              <Input
                label="Tên bài hát (để trống sẽ lấy tên tệp)"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
              />
            )}

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Nghệ sĩ / Nguồn"
                value={uploadArtist}
                onChange={(e) => setUploadArtist(e.target.value)}
              />
              <Select
                label="Thể loại"
                value={uploadGenre}
                onChange={(e) => setUploadGenre(e.target.value)}
                options={GENRE_OPTIONS.map((g) => ({ value: g, label: g }))}
              />
            </div>

            {uploadFiles.length <= 1 && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Ảnh bìa (tùy chọn, PNG/JPG/WEBP &lt;= 5MB)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-[var(--text-secondary)]"
                />
              </div>
            )}

            <Button
              type="submit"
              loading={musicMut.uploadTrack.isPending || musicMut.uploadBatch.isPending}
              leftIcon={<Upload className="h-4 w-4" />}
            >
              {uploadFiles.length > 1 ? `Tải lên ${uploadFiles.length} tệp` : 'Tải lên Storage'}
            </Button>
          </form>
        </Card>

        {/* Direct Media URL with live classify + playability check */}
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-[var(--color-primary)]" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Thêm bằng Direct Media URL (Có kiểm tra phát thực tế)
            </h3>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Chỉ chấp nhận liên kết trực tiếp (MP3, OGG, WAV, MP4, MOV, luồng CDN). Tự động từ chối liên kết nền tảng ngoài như YouTube, Spotify, Zing MP3, TikTok.
          </p>

          <form onSubmit={(e) => void handleAddDirectTrack(e)} className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Input
                  label="Direct Media URL"
                  placeholder="https://cdn.example.com/tracks/lofi-study.mp3"
                  value={directUrl}
                  onChange={(e) => {
                    setDirectUrl(e.target.value);
                    setProbeResult(null);
                    setProbeError(null);
                  }}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                loading={musicMut.probeUrl.isPending}
                onClick={() => void handleProbeDirectUrl()}
                disabled={!directUrl.trim()}
                className="shrink-0"
              >
                Kiểm tra URL
              </Button>
            </div>

            {liveClassification && !liveClassification.valid && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{liveClassification.reason}</span>
              </div>
            )}

            {probeResult && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    Phát được ({probeResult.mediaKind === 'video_audio_only' ? 'Video chỉ lấy âm thanh' : 'Audio'})
                  </p>
                  <p>
                    MIME: {probeResult.mimeHint || 'Không xác định'} • Thời lượng:{' '}
                    {probeResult.durationSeconds
                      ? formatDurationSeconds(probeResult.durationSeconds)
                      : 'Luồng stream'}
                  </p>
                </div>
              </div>
            )}

            {probeError && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{probeError}</span>
              </div>
            )}

            <Input
              label="Tên bài hát"
              value={directTitle}
              onChange={(e) => setDirectTitle(e.target.value)}
              required
            />

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Nghệ sĩ / Nguồn"
                value={directArtist}
                onChange={(e) => setDirectArtist(e.target.value)}
              />
              <Select
                label="Thể loại"
                value={directGenre}
                onChange={(e) => setDirectGenre(e.target.value)}
                options={GENRE_OPTIONS.map((g) => ({ value: g, label: g }))}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Ảnh bìa (tùy chọn)
              </label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setDirectCoverFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-[var(--text-secondary)]"
              />
            </div>

            <Button
              type="submit"
              loading={musicMut.addDirectTrack.isPending}
              disabled={Boolean(liveClassification && !liveClassification.valid)}
            >
              Kiểm tra & Lưu Direct URL
            </Button>
          </form>
        </Card>
      </div>

      {/* Tracks List */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Music className="h-5 w-5 text-[var(--color-primary)]" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Kho nhạc hiện có ({tracks.length})
            </h3>
          </div>
        </div>
        {tracks.length === 0 ? (
          <EmptyState title="Chưa có bản nhạc nào" description="Hãy tải nhạc lên hoặc thêm Direct Media URL." />
        ) : (
          <div className="divide-y divide-[var(--border-default)] max-h-80 overflow-y-auto">
            {tracks.map((track) => (
              <div
                key={track.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary-light)] text-[var(--color-primary)]">
                    {track.media_kind === 'video_audio_only' ? (
                      <Video className="h-4 w-4" />
                    ) : (
                      <Disc3 className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[var(--text-primary)]">{track.title}</p>
                    <p className="truncate text-xs text-[var(--text-secondary)]">
                      {track.artist || 'Không rõ nghệ sĩ'} • {track.genre} •{' '}
                      {track.source_type === 'storage' ? 'Storage' : 'Direct URL'}
                      {track.media_kind === 'video_audio_only' ? ' • Audio-only Video' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={track.is_active ? 'success' : 'neutral'}>
                    {track.is_active ? 'Đang bật' : 'Đã ẩn'}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void musicMut.updateTrack.mutateAsync({
                        id: track.id,
                        payload: { is_active: !track.is_active },
                      })
                    }
                  >
                    {track.is_active ? 'Ẩn' : 'Bật'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDeleteTarget({ type: 'track', item: track })}
                    aria-label="Xóa bản nhạc"
                  >
                    <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Curated Playlists + Ambient Sounds */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Curated Playlists */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ListMusic className="h-5 w-5 text-[var(--color-primary)]" />
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Playlist tuyển chọn công khai ({curatedPlaylists.length})
              </h3>
            </div>
            <Button
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setPlaylistModalOpen(true)}
            >
              Tạo playlist
            </Button>
          </div>

          {curatedPlaylists.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Chưa có playlist tuyển chọn nào của Admin.
            </p>
          ) : (
            <div className="space-y-3">
              <Select
                label="Chọn playlist để chỉnh sửa"
                value={activePlaylist?.id ?? ''}
                onChange={(e) => setSelectedPlaylistId(e.target.value)}
                options={curatedPlaylists.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.tracks.length} bài)`,
                }))}
              />

              {activePlaylist && (
                <>
                  <div className="flex gap-2">
                    <Select
                      value={trackToAddId}
                      placeholder="Chọn bài hát để thêm..."
                      onChange={(e) => setTrackToAddId(e.target.value)}
                      options={tracks.map((t) => ({
                        value: t.id,
                        label: `${t.title} (${t.genre})`,
                      }))}
                    />
                    <Button
                      size="sm"
                      disabled={!trackToAddId}
                      onClick={() =>
                        void musicMut.addPlaylistItem
                          .mutateAsync({
                            playlistId: activePlaylist.id,
                            trackId: trackToAddId,
                            position: activePlaylist.tracks.length,
                          })
                          .then(() => {
                            setTrackToAddId('');
                            showToast({ title: 'Đã thêm vào playlist', variant: 'success' });
                          })
                      }
                      className="shrink-0"
                    >
                      Thêm
                    </Button>
                  </div>

                  <div className="divide-y divide-[var(--border-default)] max-h-44 overflow-y-auto">
                    {activePlaylist.tracks.map((t) => (
                      <div key={t.id} className="flex items-center justify-between py-1.5 text-xs">
                        <span className="truncate text-[var(--text-primary)]">{t.title}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void musicMut.removePlaylistItem.mutateAsync({
                              playlistId: activePlaylist.id,
                              trackId: t.id,
                            })
                          }
                          className="text-[var(--color-danger)] hover:underline"
                        >
                          Gỡ
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </Card>

        {/* Ambient Sounds */}
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <Volume2 className="h-5 w-5 text-[var(--color-primary)]" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Âm thanh nền (Ambient Sounds — {ambientSounds.length})
            </h3>
          </div>

          <form onSubmit={(e) => void handleAddAmbient(e)} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                size="sm"
                variant={ambientMode === 'storage' ? 'primary' : 'outline'}
                onClick={() => setAmbientMode('storage')}
              >
                Tải tệp lên
              </Button>
              <Button
                type="button"
                size="sm"
                variant={ambientMode === 'direct_url' ? 'primary' : 'outline'}
                onClick={() => setAmbientMode('direct_url')}
              >
                Direct Media URL
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Tên âm thanh"
                placeholder="Ví dụ: Tiếng mưa rơi"
                value={ambientName}
                onChange={(e) => setAmbientName(e.target.value)}
                required
              />
              <Input
                label="Nhóm"
                placeholder="Thiên nhiên / Quán cà phê"
                value={ambientCategory}
                onChange={(e) => setAmbientCategory(e.target.value)}
              />
            </div>
            {ambientMode === 'storage' ? (
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => setAmbientFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-[var(--text-secondary)]"
              />
            ) : (
              <Input
                label="Direct URL âm thanh nền"
                placeholder="https://cdn.example.com/ambient/rain.mp3"
                value={ambientUrl}
                onChange={(e) => setAmbientUrl(e.target.value)}
              />
            )}
            <Button
              type="submit"
              size="sm"
              loading={musicMut.uploadAmbient.isPending || musicMut.addDirectAmbient.isPending}
            >
              Thêm âm thanh nền
            </Button>
          </form>

          <div className="divide-y divide-[var(--border-default)] max-h-40 overflow-y-auto">
            {ambientSounds.map((sound) => (
              <div key={sound.id} className="flex items-center justify-between py-2 text-xs">
                <div>
                  <span className="font-medium text-[var(--text-primary)]">{sound.name}</span>
                  <span className="ml-2 text-[var(--text-secondary)]">({sound.category})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget({ type: 'ambient', item: sound })}
                  className="text-[var(--color-danger)] hover:underline"
                >
                  Xóa
                </button>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Modal
        open={playlistModalOpen}
        onClose={() => setPlaylistModalOpen(false)}
        size="sm"
        title="Tạo Playlist tuyển chọn"
        footer={
          <>
            <Button variant="outline" onClick={() => setPlaylistModalOpen(false)}>
              Hủy
            </Button>
            <Button
              type="submit"
              form="admin-playlist-form"
              loading={musicMut.createPlaylist.isPending}
            >
              Tạo playlist
            </Button>
          </>
        }
      >
        <form
          id="admin-playlist-form"
          onSubmit={(e) => void handleCreateCuratedPlaylist(e)}
          className="space-y-3"
        >
          <Input
            label="Tên playlist"
            value={plName}
            onChange={(e) => setPlName(e.target.value)}
            required
          />
          <Textarea
            label="Mô tả"
            rows={2}
            value={plDesc}
            onChange={(e) => setPlDesc(e.target.value)}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.type === 'track') {
            await musicMut.removeTrack.mutateAsync(deleteTarget.item);
          } else {
            await musicMut.removeAmbient.mutateAsync(deleteTarget.item);
          }
          showToast({ title: 'Đã xóa khỏi thư viện âm thanh', variant: 'success' });
          setDeleteTarget(null);
        }}
        title="Xác nhận xóa?"
        description="Tệp âm thanh và dữ liệu liên quan sẽ bị xóa vĩnh viễn."
        confirmLabel="Xóa"
        loading={musicMut.removeTrack.isPending || musicMut.removeAmbient.isPending}
      />
    </div>
  );
}
