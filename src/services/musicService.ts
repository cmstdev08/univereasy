import { isSupabaseConfigured, supabase } from './supabase';
import {
  buildAmbientStoragePath,
  buildCoverStoragePath,
  buildMusicStoragePath,
  deleteStorageObject,
  uploadValidatedFile,
} from './storageService';
import {
  classifyMediaUrl,
  probeDirectMediaPlayability,
  type MediaProbeResult,
} from '@/utils/mediaValidator';
import type {
  AmbientSound,
  MediaKind,
  MusicPlaylist,
  MusicTrack,
  TableInsert,
  TableUpdate,
  UserMusicPreferences,
} from '@/types/domain';

function requireConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase chưa được cấu hình biến môi trường.');
  }
}

export interface PlaylistWithTracks extends MusicPlaylist {
  tracks: MusicTrack[];
}

export interface UploadMusicTrackInput {
  file: File;
  coverFile?: File | null;
  title?: string;
  artist?: string | null;
  genre?: string;
  uploadedBy?: string | null;
  durationSeconds?: number | null;
}

export interface CreateDirectMusicTrackInput {
  directUrl: string;
  title: string;
  artist?: string | null;
  genre?: string;
  coverFile?: File | null;
  uploadedBy?: string | null;
  skipProbe?: boolean;
}

export async function listMusicTracks(includeInactive = false): Promise<MusicTrack[]> {
  if (!isSupabaseConfigured) return [];
  let query = supabase
    .from('music_tracks')
    .select('*')
    .order('created_at', { ascending: false });

  if (!includeInactive) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function validateAndProbeDirectMediaUrl(
  rawUrl: string
): Promise<MediaProbeResult & { normalizedUrl: string }> {
  const classified = classifyMediaUrl(rawUrl);
  if (!classified.valid) {
    throw new Error(classified.reason);
  }

  const probe = await probeDirectMediaPlayability(classified.normalizedUrl);
  if (!probe.ok) {
    throw new Error(probe.errorMessage || 'Không thể phát đường dẫn media này.');
  }

  return {
    ...probe,
    normalizedUrl: classified.normalizedUrl,
  };
}

export async function uploadMusicTrackFromFile(
  input: UploadMusicTrackInput
): Promise<MusicTrack> {
  requireConfigured();

  const storagePath = buildMusicStoragePath(input.file.name);
  const { validation } = await uploadValidatedFile({
    file: input.file,
    category: 'music',
    bucket: 'music',
    path: storagePath,
  });

  let coverPath: string | null = null;
  if (input.coverFile) {
    const cPath = buildCoverStoragePath(input.coverFile.name);
    const coverUpload = await uploadValidatedFile({
      file: input.coverFile,
      category: 'cover',
      bucket: 'music-covers',
      path: cPath,
    });
    coverPath = coverUpload.path;
  }

  const isVideoAudioOnly =
    validation.mime.startsWith('video/') ||
    ['mp4', 'mov', 'webm'].includes(validation.ext);
  const mediaKind: MediaKind = isVideoAudioOnly ? 'video_audio_only' : 'audio';
  const fallbackTitle = input.file.name.replace(/\.[^/.]+$/, '');

  const { data, error } = await supabase
    .from('music_tracks')
    .insert({
      title: input.title?.trim() || fallbackTitle,
      artist: input.artist?.trim() || null,
      genre: input.genre?.trim() || 'Lofi',
      source_type: 'storage',
      storage_path: storagePath,
      cover_path: coverPath,
      media_kind: mediaKind,
      audio_only: true,
      mime_type: validation.mime,
      duration_seconds: input.durationSeconds ?? null,
      uploaded_by: input.uploadedBy ?? null,
      is_active: true,
    })
    .select('*')
    .single();

  if (error || !data) {
    await deleteStorageObject('music', storagePath).catch(() => undefined);
    if (coverPath) {
      await deleteStorageObject('music-covers', coverPath).catch(() => undefined);
    }
    throw new Error(error?.message || 'Không thể lưu bản nhạc.');
  }

  return data;
}

export async function uploadMultipleMusicTracks(
  files: File[],
  defaults: { genre?: string; artist?: string | null; uploadedBy?: string | null } = {}
): Promise<{
  succeeded: MusicTrack[];
  failed: Array<{ fileName: string; reason: string }>;
}> {
  const succeeded: MusicTrack[] = [];
  const failed: Array<{ fileName: string; reason: string }> = [];

  for (const file of files) {
    try {
      const track = await uploadMusicTrackFromFile({
        file,
        genre: defaults.genre,
        artist: defaults.artist,
        uploadedBy: defaults.uploadedBy,
      });
      succeeded.push(track);
    } catch (err) {
      failed.push({
        fileName: file.name,
        reason: err instanceof Error ? err.message : 'Lỗi tải lên không xác định.',
      });
    }
  }

  return { succeeded, failed };
}

export async function createDirectUrlMusicTrack(
  input: CreateDirectMusicTrackInput
): Promise<MusicTrack> {
  requireConfigured();

  const classified = classifyMediaUrl(input.directUrl);
  if (!classified.valid) {
    throw new Error(classified.reason);
  }

  let mediaKind: MediaKind = 'audio';
  let mimeType: string | null = null;
  let durationSeconds: number | null = null;

  if (!input.skipProbe) {
    const probe = await probeDirectMediaPlayability(classified.normalizedUrl);
    if (!probe.ok) {
      throw new Error(probe.errorMessage || 'Đường dẫn Direct Media URL không phát được.');
    }
    mediaKind = probe.mediaKind;
    mimeType = probe.mimeHint;
    durationSeconds = probe.durationSeconds;
  }

  let coverPath: string | null = null;
  if (input.coverFile) {
    const cPath = buildCoverStoragePath(input.coverFile.name);
    const coverUpload = await uploadValidatedFile({
      file: input.coverFile,
      category: 'cover',
      bucket: 'music-covers',
      path: cPath,
    });
    coverPath = coverUpload.path;
  }

  const { data, error } = await supabase
    .from('music_tracks')
    .insert({
      title: input.title.trim(),
      artist: input.artist?.trim() || null,
      genre: input.genre?.trim() || 'Lofi',
      source_type: 'direct_url',
      direct_url: classified.normalizedUrl,
      cover_path: coverPath,
      media_kind: mediaKind,
      audio_only: true,
      mime_type: mimeType,
      duration_seconds: durationSeconds,
      uploaded_by: input.uploadedBy ?? null,
      is_active: true,
    })
    .select('*')
    .single();

  if (error || !data) {
    if (coverPath) {
      await deleteStorageObject('music-covers', coverPath).catch(() => undefined);
    }
    throw new Error(error?.message || 'Không thể thêm nhạc từ Direct Media URL.');
  }

  return data;
}

export async function updateMusicTrack(
  trackId: string,
  payload: TableUpdate<'music_tracks'>
): Promise<MusicTrack> {
  requireConfigured();
  const { data, error } = await supabase
    .from('music_tracks')
    .update(payload)
    .eq('id', trackId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật thông tin bản nhạc.');
  }
  return data;
}

export async function deleteMusicTrack(
  track: Pick<MusicTrack, 'id' | 'storage_path' | 'cover_path'>
): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('music_tracks').delete().eq('id', track.id);
  if (error) throw new Error(error.message);

  if (track.storage_path) {
    await deleteStorageObject('music', track.storage_path).catch(() => undefined);
  }
  if (track.cover_path) {
    await deleteStorageObject('music-covers', track.cover_path).catch(() => undefined);
  }
}

// ---- Playlists ----

export async function listMusicPlaylists(): Promise<PlaylistWithTracks[]> {
  if (!isSupabaseConfigured) return [];

  const { data: playlists, error } = await supabase
    .from('music_playlists')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  if (!playlists || playlists.length === 0) return [];

  const playlistIds = playlists.map((p) => p.id);
  const { data: items, error: itemsErr } = await supabase
    .from('music_playlist_items')
    .select('playlist_id, track_id, position')
    .in('playlist_id', playlistIds)
    .order('position', { ascending: true });

  if (itemsErr) throw new Error(itemsErr.message);

  const trackIds = Array.from(new Set((items ?? []).map((i) => i.track_id)));
  const tracksById = new Map<string, MusicTrack>();
  if (trackIds.length > 0) {
    const { data: trackRows, error: tracksErr } = await supabase
      .from('music_tracks')
      .select('*')
      .in('id', trackIds);
    if (tracksErr) throw new Error(tracksErr.message);
    for (const t of trackRows ?? []) {
      tracksById.set(t.id, t);
    }
  }

  const trackMap = new Map<string, MusicTrack[]>();
  for (const row of items ?? []) {
    const track = tracksById.get(row.track_id);
    if (!track) continue;
    const arr = trackMap.get(row.playlist_id) ?? [];
    arr.push(track);
    trackMap.set(row.playlist_id, arr);
  }

  return playlists.map((pl) => ({
    ...pl,
    tracks: trackMap.get(pl.id) ?? [],
  }));
}

export async function createMusicPlaylist(
  payload: TableInsert<'music_playlists'>
): Promise<MusicPlaylist> {
  requireConfigured();
  const { data, error } = await supabase
    .from('music_playlists')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo danh sách phát mới.');
  }
  return data;
}

export async function deleteMusicPlaylist(playlistId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('music_playlists').delete().eq('id', playlistId);
  if (error) throw new Error(error.message);
}

export async function addTrackToPlaylist(
  playlistId: string,
  trackId: string,
  position = 0
): Promise<void> {
  requireConfigured();
  const { error } = await supabase
    .from('music_playlist_items')
    .upsert(
      { playlist_id: playlistId, track_id: trackId, position },
      { onConflict: 'playlist_id,track_id' }
    );
  if (error) throw new Error(error.message);
}

export async function removeTrackFromPlaylist(
  playlistId: string,
  trackId: string
): Promise<void> {
  requireConfigured();
  const { error } = await supabase
    .from('music_playlist_items')
    .delete()
    .eq('playlist_id', playlistId)
    .eq('track_id', trackId);
  if (error) throw new Error(error.message);
}

// ---- Ambient Sounds ----

export async function listAmbientSounds(includeInactive = false): Promise<AmbientSound[]> {
  if (!isSupabaseConfigured) return [];
  let query = supabase
    .from('ambient_sounds')
    .select('*')
    .order('name', { ascending: true });

  if (!includeInactive) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createAmbientSoundFromFile(params: {
  file: File;
  name: string;
  category: string;
  icon?: string | null;
}): Promise<AmbientSound> {
  requireConfigured();
  const storagePath = buildAmbientStoragePath(params.file.name);
  await uploadValidatedFile({
    file: params.file,
    category: 'ambient',
    bucket: 'ambient-sounds',
    path: storagePath,
  });

  const { data, error } = await supabase
    .from('ambient_sounds')
    .insert({
      name: params.name.trim(),
      category: params.category.trim(),
      source_type: 'storage',
      storage_path: storagePath,
      icon: params.icon ?? null,
      is_active: true,
    })
    .select('*')
    .single();

  if (error || !data) {
    await deleteStorageObject('ambient-sounds', storagePath).catch(() => undefined);
    throw new Error(error?.message || 'Không thể thêm âm thanh nền.');
  }
  return data;
}

export async function createAmbientSoundFromUrl(params: {
  directUrl: string;
  name: string;
  category: string;
  icon?: string | null;
  skipProbe?: boolean;
}): Promise<AmbientSound> {
  requireConfigured();
  const classified = classifyMediaUrl(params.directUrl);
  if (!classified.valid) {
    throw new Error(classified.reason);
  }
  if (!params.skipProbe) {
    const probe = await probeDirectMediaPlayability(classified.normalizedUrl);
    if (!probe.ok) {
      throw new Error(probe.errorMessage || 'URL âm thanh nền không phát được.');
    }
  }

  const { data, error } = await supabase
    .from('ambient_sounds')
    .insert({
      name: params.name.trim(),
      category: params.category.trim(),
      source_type: 'direct_url',
      direct_url: classified.normalizedUrl,
      icon: params.icon ?? null,
      is_active: true,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể thêm âm thanh nền từ URL.');
  }
  return data;
}

export async function deleteAmbientSound(
  sound: Pick<AmbientSound, 'id' | 'storage_path'>
): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('ambient_sounds').delete().eq('id', sound.id);
  if (error) throw new Error(error.message);
  if (sound.storage_path) {
    await deleteStorageObject('ambient-sounds', sound.storage_path).catch(() => undefined);
  }
}

export async function getUserMusicPreferences(
  userId: string
): Promise<UserMusicPreferences | null> {
  if (!isSupabaseConfigured || !userId) return null;
  const { data, error } = await supabase
    .from('user_music_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ?? null;
}
