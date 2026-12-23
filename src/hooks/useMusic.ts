import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useMusic } from '@/contexts/MusicContext';
import {
  addTrackToPlaylist,
  createAmbientSoundFromFile,
  createAmbientSoundFromUrl,
  createDirectUrlMusicTrack,
  createMusicPlaylist,
  deleteAmbientSound,
  deleteMusicPlaylist,
  deleteMusicTrack,
  getUserMusicPreferences,
  listAmbientSounds,
  listMusicPlaylists,
  listMusicTracks,
  removeTrackFromPlaylist,
  updateMusicTrack,
  uploadMultipleMusicTracks,
  uploadMusicTrackFromFile,
  validateAndProbeDirectMediaUrl,
  type CreateDirectMusicTrackInput,
  type UploadMusicTrackInput,
} from '@/services/musicService';
import type { AmbientSound, MusicTrack, TableInsert, TableUpdate } from '@/types/domain';

export const musicKeys = {
  all: ['music'] as const,
  tracks: (includeInactive: boolean) => ['music', 'tracks', includeInactive] as const,
  playlists: ['music', 'playlists'] as const,
  ambient: (includeInactive: boolean) => ['music', 'ambient', includeInactive] as const,
  preferences: (userId: string) => ['music', 'preferences', userId] as const,
};

export function useMusicTracks(includeInactive = false) {
  return useQuery({
    queryKey: musicKeys.tracks(includeInactive),
    queryFn: () => listMusicTracks(includeInactive),
  });
}

export function useMusicPlaylists() {
  return useQuery({
    queryKey: musicKeys.playlists,
    queryFn: () => listMusicPlaylists(),
  });
}

export function useAmbientSounds(includeInactive = false) {
  return useQuery({
    queryKey: musicKeys.ambient(includeInactive),
    queryFn: () => listAmbientSounds(includeInactive),
  });
}

export function useUserMusicPreferences() {
  const { user } = useAuth();
  return useQuery({
    queryKey: musicKeys.preferences(user?.id ?? ''),
    queryFn: () => getUserMusicPreferences(user!.id),
    enabled: Boolean(user?.id),
  });
}

export function useMusicMutations() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { refreshLibrary } = useMusic();

  const invalidateAll = async () => {
    void qc.invalidateQueries({ queryKey: musicKeys.all });
    await refreshLibrary().catch(() => undefined);
  };

  const probeUrl = useMutation({
    mutationFn: (rawUrl: string) => validateAndProbeDirectMediaUrl(rawUrl),
  });

  const uploadTrack = useMutation({
    mutationFn: (input: UploadMusicTrackInput) =>
      uploadMusicTrackFromFile({
        ...input,
        uploadedBy: input.uploadedBy ?? user?.id ?? null,
      }),
    onSuccess: invalidateAll,
  });

  const uploadBatch = useMutation({
    mutationFn: (params: {
      files: File[];
      genre?: string;
      artist?: string | null;
    }) =>
      uploadMultipleMusicTracks(params.files, {
        genre: params.genre,
        artist: params.artist,
        uploadedBy: user?.id ?? null,
      }),
    onSuccess: invalidateAll,
  });

  const addDirectTrack = useMutation({
    mutationFn: (input: CreateDirectMusicTrackInput) =>
      createDirectUrlMusicTrack({
        ...input,
        uploadedBy: input.uploadedBy ?? user?.id ?? null,
      }),
    onSuccess: invalidateAll,
  });

  const updateTrack = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TableUpdate<'music_tracks'> }) =>
      updateMusicTrack(id, payload),
    onSuccess: invalidateAll,
  });

  const removeTrack = useMutation({
    mutationFn: (track: Pick<MusicTrack, 'id' | 'storage_path' | 'cover_path'>) =>
      deleteMusicTrack(track),
    onSuccess: invalidateAll,
  });

  const createPlaylist = useMutation({
    mutationFn: (payload: TableInsert<'music_playlists'>) => createMusicPlaylist(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: musicKeys.playlists });
    },
  });

  const removePlaylist = useMutation({
    mutationFn: (playlistId: string) => deleteMusicPlaylist(playlistId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: musicKeys.playlists });
    },
  });

  const addPlaylistItem = useMutation({
    mutationFn: (params: { playlistId: string; trackId: string; position?: number }) =>
      addTrackToPlaylist(params.playlistId, params.trackId, params.position),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: musicKeys.playlists });
    },
  });

  const removePlaylistItem = useMutation({
    mutationFn: (params: { playlistId: string; trackId: string }) =>
      removeTrackFromPlaylist(params.playlistId, params.trackId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: musicKeys.playlists });
    },
  });

  const uploadAmbient = useMutation({
    mutationFn: (params: {
      file: File;
      name: string;
      category: string;
      icon?: string | null;
    }) => createAmbientSoundFromFile(params),
    onSuccess: invalidateAll,
  });

  const addDirectAmbient = useMutation({
    mutationFn: (params: {
      directUrl: string;
      name: string;
      category: string;
      icon?: string | null;
      skipProbe?: boolean;
    }) => createAmbientSoundFromUrl(params),
    onSuccess: invalidateAll,
  });

  const removeAmbient = useMutation({
    mutationFn: (sound: Pick<AmbientSound, 'id' | 'storage_path'>) =>
      deleteAmbientSound(sound),
    onSuccess: invalidateAll,
  });

  return {
    probeUrl,
    uploadTrack,
    uploadBatch,
    addDirectTrack,
    updateTrack,
    removeTrack,
    createPlaylist,
    removePlaylist,
    addPlaylistItem,
    removePlaylistItem,
    uploadAmbient,
    addDirectAmbient,
    removeAmbient,
  };
}
