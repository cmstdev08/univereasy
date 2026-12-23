import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, supabase } from '@/services/supabase';
import type {
  AmbientMixMap,
  AmbientSound,
  MusicTrack,
  RepeatMode,
  UserMusicPreferences,
} from '@/types/domain';
import type { Json } from '@/types/database';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface SignedUrlEntry {
  url: string;
  expiresAt: number;
}

interface MusicContextValue {
  tracks: MusicTrack[];
  ambientSounds: AmbientSound[];
  queue: MusicTrack[];
  currentTrack: MusicTrack | null;
  currentPlaylistId: string | null;
  coverUrlMap: Record<string, string>;
  isPlaying: boolean;
  isLoadingTrack: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffleEnabled: boolean;
  repeatMode: RepeatMode;
  ambientMix: AmbientMixMap;
  audioOnlyVideoMode: boolean;
  hasUserInteracted: boolean;
  playTrack: (track: MusicTrack, nextQueue?: MusicTrack[], playlistId?: string | null) => Promise<void>;
  togglePlay: () => Promise<void>;
  pause: () => void;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  seekTo: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  setRepeatMode: (mode: RepeatMode) => void;
  setQueue: (tracks: MusicTrack[], playlistId?: string | null) => void;
  toggleAmbient: (soundId: string) => Promise<void>;
  setAmbientVolume: (soundId: string, volume: number) => void;
  refreshLibrary: () => Promise<void>;
  registerUserInteraction: () => void;
}

const MusicContext = createContext<MusicContextValue | undefined>(undefined);

const SIGNED_URL_TTL_SECONDS = 3600;
const SIGNED_URL_REFRESH_BUFFER_MS = 10 * 60 * 1000;

function parseAmbientMix(raw: Json | undefined, forceDisabled = false): AmbientMixMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: AmbientMixMap = {};
  for (const [key, val] of Object.entries(raw)) {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as Record<string, unknown>;
      result[key] = {
        volume: typeof obj.volume === 'number' ? Math.max(0, Math.min(1, obj.volume)) : 0.5,
        enabled: forceDisabled ? false : Boolean(obj.enabled),
      };
    }
  }
  return result;
}

export function MusicProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ambientElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const signedUrlCacheRef = useRef<Map<string, SignedUrlEntry>>(new Map());
  const hasUserInteractedRef = useRef<boolean>(false);
  const pendingSeekRef = useRef<number | null>(null);
  const persistTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydratedUserRef = useRef<string | null>(null);

  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [ambientSounds, setAmbientSounds] = useState<AmbientSound[]>([]);
  const [queue, setQueueState] = useState<MusicTrack[]>([]);
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(null);
  const [currentPlaylistId, setCurrentPlaylistId] = useState<string | null>(null);
  const [coverUrlMap, setCoverUrlMap] = useState<Record<string, string>>({});
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLoadingTrack, setIsLoadingTrack] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolumeState] = useState<number>(0.6);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const volumeRef = useRef<number>(volume);
  volumeRef.current = volume;
  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;
  const [shuffleEnabled, setShuffleEnabled] = useState<boolean>(false);
  const [repeatMode, setRepeatModeState] = useState<RepeatMode>('off');
  const [ambientMix, setAmbientMix] = useState<AmbientMixMap>({});
  const [hasUserInteracted, setHasUserInteracted] = useState<boolean>(false);

  const audioOnlyVideoMode = currentTrack?.media_kind === 'video_audio_only';

  const getActiveMediaElement = useCallback(
    (track: MusicTrack | null): HTMLMediaElement | null => {
      if (track?.media_kind === 'video_audio_only') {
        return videoRef.current;
      }
      return audioRef.current;
    },
    []
  );

  const stopInactiveElement = useCallback((activeKind: 'audio' | 'video_audio_only') => {
    const inactive = activeKind === 'video_audio_only' ? audioRef.current : videoRef.current;
    if (inactive) {
      try {
        inactive.pause();
        inactive.removeAttribute('src');
        inactive.load();
      } catch {
        // Ignore cleanup errors in jsdom
      }
    }
  }, []);

  const resolveSignedUrl = useCallback(async (bucket: string, path: string): Promise<string | null> => {
    if (!isSupabaseConfigured || !path) return null;
    const cacheKey = `${bucket}:${path}`;
    const cached = signedUrlCacheRef.current.get(cacheKey);
    if (cached && cached.expiresAt - SIGNED_URL_REFRESH_BUFFER_MS > Date.now()) {
      return cached.url;
    }
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (error || !data?.signedUrl) {
      return null;
    }
    signedUrlCacheRef.current.set(cacheKey, {
      url: data.signedUrl,
      expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
    });
    return data.signedUrl;
  }, []);

  const resolveTrackMediaUrl = useCallback(
    async (track: MusicTrack): Promise<string | null> => {
      if (track.source_type === 'direct_url') {
        return track.direct_url ?? null;
      }
      if (track.storage_path) {
        return resolveSignedUrl('music', track.storage_path);
      }
      return null;
    },
    [resolveSignedUrl]
  );

  const resolveAmbientMediaUrl = useCallback(
    async (sound: AmbientSound): Promise<string | null> => {
      if (sound.source_type === 'direct_url') {
        return sound.direct_url ?? null;
      }
      if (sound.storage_path) {
        return resolveSignedUrl('ambient-sounds', sound.storage_path);
      }
      return null;
    },
    [resolveSignedUrl]
  );

  const registerUserInteraction = useCallback(() => {
    if (!hasUserInteractedRef.current) {
      hasUserInteractedRef.current = true;
      setHasUserInteracted(true);
    }
  }, []);

  const loadTrackIntoElement = useCallback(
    async (track: MusicTrack, shouldPlay: boolean, seekSeconds?: number) => {
      const targetEl = getActiveMediaElement(track);
      if (!targetEl) return;

      stopInactiveElement(track.media_kind);
      setIsLoadingTrack(true);

      const resolvedUrl = await resolveTrackMediaUrl(track);
      if (!resolvedUrl) {
        setIsLoadingTrack(false);
        setIsPlaying(false);
        showToast({
          title: 'Không thể tải bản nhạc',
          description: 'Không tìm thấy nguồn phát hợp lệ cho bài hát này.',
          variant: 'error',
        });
        return;
      }

      pendingSeekRef.current =
        typeof seekSeconds === 'number' && seekSeconds > 0 ? seekSeconds : null;

      targetEl.volume = isMutedRef.current ? 0 : volumeRef.current;
      targetEl.muted = isMutedRef.current;

      if (targetEl.src !== resolvedUrl) {
        targetEl.src = resolvedUrl;
      }

      if (!shouldPlay) {
        setIsLoadingTrack(false);
        return;
      }

      if (!hasUserInteractedRef.current) {
        setIsLoadingTrack(false);
        setIsPlaying(false);
        return;
      }

      try {
        await targetEl.play();
        setIsPlaying(true);
      } catch (err) {
        setIsPlaying(false);
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError') {
          showToast({
            title: 'Cần tương tác để phát nhạc',
            description: 'Nhấn nút Phát để bắt đầu nghe nhạc nền học tập.',
            variant: 'info',
          });
        } else {
          showToast({
            title: 'Lỗi phát nhạc',
            description: 'Trình duyệt không thể phát luồng âm thanh này.',
            variant: 'error',
          });
        }
      } finally {
        setIsLoadingTrack(false);
      }
    },
    [
      getActiveMediaElement,
      resolveTrackMediaUrl,
      showToast,
      stopInactiveElement,
    ]
  );

  const schedulePersistPreferences = useCallback(
    (overrides?: Partial<{
      currentTrackId: string | null;
      currentPlaylistId: string | null;
      volume: number;
      isMuted: boolean;
      shuffleEnabled: boolean;
      repeatMode: RepeatMode;
      positionSeconds: number;
      ambientMix: AmbientMixMap;
    }>) => {
      if (!isSupabaseConfigured || !user) return;
      if (persistTimeoutRef.current) {
        clearTimeout(persistTimeoutRef.current);
      }
      persistTimeoutRef.current = setTimeout(() => {
        const payload = {
          user_id: user.id,
          current_track_id:
            overrides?.currentTrackId !== undefined
              ? overrides.currentTrackId
              : (currentTrack?.id ?? null),
          current_playlist_id:
            overrides?.currentPlaylistId !== undefined
              ? overrides.currentPlaylistId
              : currentPlaylistId,
          volume: overrides?.volume ?? volume,
          is_muted: overrides?.isMuted ?? isMuted,
          shuffle_enabled: overrides?.shuffleEnabled ?? shuffleEnabled,
          repeat_mode: overrides?.repeatMode ?? repeatMode,
          position_seconds: overrides?.positionSeconds ?? Math.floor(currentTime),
          ambient_mix: (overrides?.ambientMix ?? ambientMix) as unknown as Json,
          updated_at: new Date().toISOString(),
        };
        void supabase.from('user_music_preferences').upsert(payload, { onConflict: 'user_id' });
      }, 1200);
    },
    [
      ambientMix,
      currentPlaylistId,
      currentTime,
      currentTrack?.id,
      isMuted,
      repeatMode,
      shuffleEnabled,
      user,
      volume,
    ]
  );

  const refreshLibrary = useCallback(async () => {
    if (!isSupabaseConfigured) return;

    const [tracksRes, ambientRes] = await Promise.all([
      supabase
        .from('music_tracks')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('ambient_sounds')
        .select('*')
        .eq('is_active', true)
        .order('name', { ascending: true }),
    ]);

    const loadedTracks = tracksRes.data ?? [];
    const loadedAmbient = ambientRes.data ?? [];
    setTracks(loadedTracks);
    setAmbientSounds(loadedAmbient);
    setQueueState((prev) => (prev.length > 0 ? prev : loadedTracks));

    const coverEntries = await Promise.all(
      loadedTracks
        .filter((t) => Boolean(t.cover_path))
        .map(async (t) => {
          const url = await resolveSignedUrl('music-covers', t.cover_path!);
          return url ? ([t.id, url] as const) : null;
        })
    );
    const nextCovers: Record<string, string> = {};
    for (const entry of coverEntries) {
      if (entry) nextCovers[entry[0]] = entry[1];
    }
    setCoverUrlMap(nextCovers);
  }, [resolveSignedUrl]);

  useEffect(() => {
    if (!isSupabaseConfigured || !user) {
      hydratedUserRef.current = null;
      return;
    }

    let active = true;
    const init = async () => {
      await refreshLibrary();
      if (!active || hydratedUserRef.current === user.id) return;
      hydratedUserRef.current = user.id;

      const { data: prefs } = await supabase
        .from('user_music_preferences')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!active || !prefs) return;
      const typedPrefs = prefs as UserMusicPreferences;
      const hydratedVolume = Number(typedPrefs.volume ?? 0.6);
      const hydratedMuted = Boolean(typedPrefs.is_muted);
      volumeRef.current = hydratedVolume;
      isMutedRef.current = hydratedMuted;
      setVolumeState(hydratedVolume);
      setIsMuted(hydratedMuted);
      setShuffleEnabled(Boolean(typedPrefs.shuffle_enabled));
      setRepeatModeState(typedPrefs.repeat_mode ?? 'off');
      setCurrentPlaylistId(typedPrefs.current_playlist_id ?? null);
      // Force ambient enabled=false on hydration so UI matches paused audio elements on reload
      setAmbientMix(parseAmbientMix(typedPrefs.ambient_mix, true));

      if (typedPrefs.current_track_id) {
        const { data: trackRow } = await supabase
          .from('music_tracks')
          .select('*')
          .eq('id', typedPrefs.current_track_id)
          .maybeSingle();
        if (!active || !trackRow) return;
        setCurrentTrack(trackRow);
        // Restore saved position on loadedmetadata WITHOUT auto-playing
        await loadTrackIntoElement(trackRow, false, Number(typedPrefs.position_seconds ?? 0));
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [loadTrackIntoElement, refreshLibrary, user]);

  // Sync volume & mute to active element
  useEffect(() => {
    const activeEl = getActiveMediaElement(currentTrack);
    if (activeEl) {
      activeEl.volume = isMuted ? 0 : volume;
      activeEl.muted = isMuted;
    }
  }, [currentTrack, getActiveMediaElement, isMuted, volume]);

  const playTrack = useCallback(
    async (track: MusicTrack, nextQueue?: MusicTrack[], playlistId?: string | null) => {
      registerUserInteraction();
      if (nextQueue) {
        setQueueState(nextQueue);
      }
      if (playlistId !== undefined) {
        setCurrentPlaylistId(playlistId);
      }
      setCurrentTrack(track);
      setCurrentTime(0);
      await loadTrackIntoElement(track, true, 0);
      schedulePersistPreferences({
        currentTrackId: track.id,
        currentPlaylistId: playlistId !== undefined ? playlistId : currentPlaylistId,
        positionSeconds: 0,
      });
    },
    [currentPlaylistId, loadTrackIntoElement, registerUserInteraction, schedulePersistPreferences]
  );

  const pause = useCallback(() => {
    const el = getActiveMediaElement(currentTrack);
    if (el) {
      el.pause();
    }
    setIsPlaying(false);
    schedulePersistPreferences();
  }, [currentTrack, getActiveMediaElement, schedulePersistPreferences]);

  const togglePlay = useCallback(async () => {
    registerUserInteraction();
    if (!currentTrack) {
      const first = queue[0] ?? tracks[0];
      if (first) {
        await playTrack(first);
      }
      return;
    }
    const el = getActiveMediaElement(currentTrack);
    if (!el) return;
    if (isPlaying) {
      pause();
      return;
    }
    if (!el.src) {
      await loadTrackIntoElement(currentTrack, true, currentTime);
      return;
    }
    try {
      await el.play();
      setIsPlaying(true);
    } catch (err) {
      setIsPlaying(false);
      const name = err instanceof Error ? err.name : '';
      showToast({
        title: name === 'NotAllowedError' ? 'Vui lòng chạm để phát nhạc' : 'Không thể phát nhạc',
        description:
          name === 'NotAllowedError'
            ? 'Trình duyệt yêu cầu thao tác trực tiếp để phát âm thanh.'
            : 'Nguồn phát hiện không khả dụng.',
        variant: name === 'NotAllowedError' ? 'info' : 'error',
      });
    }
  }, [
    currentTime,
    currentTrack,
    getActiveMediaElement,
    isPlaying,
    loadTrackIntoElement,
    pause,
    playTrack,
    queue,
    registerUserInteraction,
    showToast,
    tracks,
  ]);

  const nextTrack = useCallback(async () => {
    const activeQueue = queue.length > 0 ? queue : tracks;
    if (activeQueue.length === 0) return;

    if (!currentTrack) {
      await playTrack(activeQueue[0]);
      return;
    }

    if (shuffleEnabled && activeQueue.length > 1) {
      const candidates = activeQueue.filter((t) => t.id !== currentTrack.id);
      const picked = candidates[Math.floor(Math.random() * candidates.length)];
      if (picked) {
        await playTrack(picked);
      }
      return;
    }

    const idx = activeQueue.findIndex((t) => t.id === currentTrack.id);
    const nextIdx = idx + 1;
    if (nextIdx < activeQueue.length) {
      await playTrack(activeQueue[nextIdx]);
    } else if (repeatMode === 'all') {
      await playTrack(activeQueue[0]);
    } else {
      pause();
    }
  }, [currentTrack, pause, playTrack, queue, repeatMode, shuffleEnabled, tracks]);

  const prevTrack = useCallback(async () => {
    const activeQueue = queue.length > 0 ? queue : tracks;
    if (activeQueue.length === 0) return;

    const el = getActiveMediaElement(currentTrack);
    if (el && el.currentTime > 3) {
      el.currentTime = 0;
      setCurrentTime(0);
      return;
    }

    if (!currentTrack) {
      await playTrack(activeQueue[0]);
      return;
    }

    const idx = activeQueue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = idx > 0 ? idx - 1 : activeQueue.length - 1;
    await playTrack(activeQueue[prevIdx]);
  }, [currentTrack, getActiveMediaElement, playTrack, queue, tracks]);

  const seekTo = useCallback(
    (seconds: number) => {
      const el = getActiveMediaElement(currentTrack);
      const clamped = Math.max(0, seconds);
      if (el) {
        el.currentTime = clamped;
      }
      setCurrentTime(clamped);
      schedulePersistPreferences({ positionSeconds: Math.floor(clamped) });
    },
    [currentTrack, getActiveMediaElement, schedulePersistPreferences]
  );

  const setVolume = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(1, Number(vol.toFixed(2))));
      setVolumeState(clamped);
      if (clamped > 0 && isMuted) {
        setIsMuted(false);
      }
      schedulePersistPreferences({ volume: clamped, isMuted: clamped === 0 ? isMuted : false });
    },
    [isMuted, schedulePersistPreferences]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      schedulePersistPreferences({ isMuted: next });
      return next;
    });
  }, [schedulePersistPreferences]);

  const toggleShuffle = useCallback(() => {
    setShuffleEnabled((prev) => {
      const next = !prev;
      schedulePersistPreferences({ shuffleEnabled: next });
      return next;
    });
  }, [schedulePersistPreferences]);

  const setRepeatMode = useCallback(
    (mode: RepeatMode) => {
      setRepeatModeState(mode);
      schedulePersistPreferences({ repeatMode: mode });
    },
    [schedulePersistPreferences]
  );

  const cycleRepeatMode = useCallback(() => {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    const next = order[(order.indexOf(repeatMode) + 1) % order.length];
    setRepeatMode(next);
  }, [repeatMode, setRepeatMode]);

  const setQueue = useCallback((nextTracks: MusicTrack[], playlistId?: string | null) => {
    setQueueState(nextTracks);
    if (playlistId !== undefined) {
      setCurrentPlaylistId(playlistId);
    }
  }, []);

  const toggleAmbient = useCallback(
    async (soundId: string) => {
      registerUserInteraction();
      const sound = ambientSounds.find((s) => s.id === soundId);
      if (!sound) return;

      const currentEntry = ambientMix[soundId] ?? { volume: 0.5, enabled: false };
      const nextEnabled = !currentEntry.enabled;

      if (nextEnabled) {
        let el = ambientElementsRef.current.get(soundId);
        if (!el && typeof Audio !== 'undefined') {
          el = new Audio();
          el.loop = true;
          el.preload = 'metadata';
          ambientElementsRef.current.set(soundId, el);
        }
        if (el) {
          const url = await resolveAmbientMediaUrl(sound);
          if (!url) {
            showToast({
              title: 'Không thể tải âm thanh nền',
              description: `Không tìm thấy nguồn phát cho "${sound.name}".`,
              variant: 'error',
            });
            return;
          }
          if (el.src !== url) {
            el.src = url;
          }
          el.volume = currentEntry.volume;
          try {
            await el.play();
          } catch {
            showToast({
              title: 'Không thể phát âm thanh nền',
              description: 'Vui lòng chạm lại để trình duyệt cho phép phát âm thanh.',
              variant: 'info',
            });
            return;
          }
        }
      } else {
        const el = ambientElementsRef.current.get(soundId);
        if (el) {
          el.pause();
        }
      }

      const nextMix: AmbientMixMap = {
        ...ambientMix,
        [soundId]: { volume: currentEntry.volume, enabled: nextEnabled },
      };
      setAmbientMix(nextMix);
      schedulePersistPreferences({ ambientMix: nextMix });
    },
    [ambientMix, ambientSounds, registerUserInteraction, resolveAmbientMediaUrl, schedulePersistPreferences, showToast]
  );

  const setAmbientVolume = useCallback(
    (soundId: string, nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, Number(nextVol.toFixed(2))));
      const el = ambientElementsRef.current.get(soundId);
      if (el) {
        el.volume = clamped;
      }
      const prevEntry = ambientMix[soundId] ?? { volume: 0.5, enabled: false };
      const nextMix: AmbientMixMap = {
        ...ambientMix,
        [soundId]: { ...prevEntry, volume: clamped },
      };
      setAmbientMix(nextMix);
      schedulePersistPreferences({ ambientMix: nextMix });
    },
    [ambientMix, schedulePersistPreferences]
  );

  // Cleanup ambient elements on unmount
  useEffect(() => {
    const mapRef = ambientElementsRef.current;
    return () => {
      if (persistTimeoutRef.current) {
        clearTimeout(persistTimeoutRef.current);
      }
      mapRef.forEach((el) => {
        try {
          el.pause();
          el.removeAttribute('src');
        } catch {
          // Ignore
        }
      });
      mapRef.clear();
    };
  }, []);

  const handleLoadedMetadata = useCallback((el: HTMLMediaElement) => {
    if (Number.isFinite(el.duration) && el.duration > 0) {
      setDuration(el.duration);
    }
    if (pendingSeekRef.current !== null) {
      const seekTarget = pendingSeekRef.current;
      pendingSeekRef.current = null;
      const safeTarget =
        Number.isFinite(el.duration) && el.duration > 0
          ? Math.min(seekTarget, el.duration)
          : seekTarget;
      el.currentTime = safeTarget;
      setCurrentTime(safeTarget);
    }
  }, []);

  const handleTimeUpdate = useCallback((el: HTMLMediaElement) => {
    setCurrentTime(el.currentTime || 0);
  }, []);

  const handleEnded = useCallback(() => {
    if (repeatMode === 'one') {
      const el = getActiveMediaElement(currentTrack);
      if (el) {
        el.currentTime = 0;
        void el.play().catch(() => setIsPlaying(false));
      }
      return;
    }
    void nextTrack();
  }, [currentTrack, getActiveMediaElement, nextTrack, repeatMode]);

  const value = useMemo<MusicContextValue>(
    () => ({
      tracks,
      ambientSounds,
      queue,
      currentTrack,
      currentPlaylistId,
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
      audioOnlyVideoMode,
      hasUserInteracted,
      playTrack,
      togglePlay,
      pause,
      nextTrack,
      prevTrack,
      seekTo,
      setVolume,
      toggleMute,
      toggleShuffle,
      cycleRepeatMode,
      setRepeatMode,
      setQueue,
      toggleAmbient,
      setAmbientVolume,
      refreshLibrary,
      registerUserInteraction,
    }),
    [
      tracks,
      ambientSounds,
      queue,
      currentTrack,
      currentPlaylistId,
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
      audioOnlyVideoMode,
      hasUserInteracted,
      playTrack,
      togglePlay,
      pause,
      nextTrack,
      prevTrack,
      seekTo,
      setVolume,
      toggleMute,
      toggleShuffle,
      cycleRepeatMode,
      setRepeatMode,
      setQueue,
      toggleAmbient,
      setAmbientVolume,
      refreshLibrary,
      registerUserInteraction,
    ]
  );

  return (
    <MusicContext.Provider value={value}>
      {children}
      {/* App-level hidden media elements without CORS restriction attributes */}
      <audio
        ref={audioRef}
        preload="metadata"
        onLoadedMetadata={(e) => handleLoadedMetadata(e.currentTarget)}
        onTimeUpdate={(e) => handleTimeUpdate(e.currentTarget)}
        onEnded={handleEnded}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />
      <video
        ref={videoRef}
        className="hidden"
        playsInline
        preload="metadata"
        onLoadedMetadata={(e) => handleLoadedMetadata(e.currentTarget)}
        onTimeUpdate={(e) => handleTimeUpdate(e.currentTarget)}
        onEnded={handleEnded}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />
    </MusicContext.Provider>
  );
}

export function useMusic(): MusicContextValue {
  const ctx = useContext(MusicContext);
  if (!ctx) {
    throw new Error('useMusic phải được sử dụng bên trong MusicProvider.');
  }
  return ctx;
}
