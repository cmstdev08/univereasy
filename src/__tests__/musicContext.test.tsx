import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AmbientSound, MusicTrack, UserMusicPreferences } from '@/types/domain';

const mockState = vi.hoisted(() => ({
  user: { id: 'student-1', email: 'sv@econ.edu.vn' },
  profile: { id: 'student-1', role: 'student' },
  tracks: [] as MusicTrack[],
  ambientSounds: [] as AmbientSound[],
  prefs: null as UserMusicPreferences | null,
  fromCalls: [] as string[],
  upsertMock: vi.fn().mockResolvedValue({ error: null }),
  createSignedUrlMock: vi.fn().mockResolvedValue({
    data: { signedUrl: 'https://signed.supabase.co/music/track.mp3' },
    error: null,
  }),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockState.user,
    profile: mockState.profile,
    loading: false,
  }),
}));

vi.mock('@/services/supabase', () => {
  const buildSelectChain = (table: string) => {
    const chain: Record<string, unknown> = {};
    chain.select = vi.fn().mockReturnValue(chain);
    chain.eq = vi.fn().mockImplementation((_col: string, val: unknown) => {
      if (table === 'music_tracks' && typeof val === 'string') {
        // maybeSingle lookup by id
        chain._trackId = val;
      }
      return chain;
    });
    chain.order = vi.fn().mockImplementation(() => {
      if (table === 'music_tracks') {
        return Promise.resolve({ data: mockState.tracks, error: null });
      }
      if (table === 'ambient_sounds') {
        return Promise.resolve({ data: mockState.ambientSounds, error: null });
      }
      return Promise.resolve({ data: [], error: null });
    });
    chain.maybeSingle = vi.fn().mockImplementation(() => {
      if (table === 'user_music_preferences') {
        return Promise.resolve({ data: mockState.prefs, error: null });
      }
      if (table === 'music_tracks') {
        const found = mockState.tracks.find((t) => t.id === chain._trackId) ?? mockState.tracks[0] ?? null;
        return Promise.resolve({ data: found, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });
    chain.upsert = mockState.upsertMock;
    return chain;
  };

  return {
    isSupabaseConfigured: true,
    supabase: {
      from: vi.fn((table: string) => {
        mockState.fromCalls.push(table);
        return buildSelectChain(table);
      }),
      storage: {
        from: vi.fn(() => ({
          createSignedUrl: mockState.createSignedUrlMock,
        })),
      },
    },
  };
});

import { ToastProvider } from '@/contexts/ToastContext';
import { MusicProvider, useMusic } from '@/contexts/MusicContext';

const TRACK_AUDIO: MusicTrack = {
  id: 'track-1',
  title: 'Lofi Kinh tế 1',
  artist: 'Studio Focus',
  genre: 'Lofi',
  source_type: 'direct_url',
  storage_path: null,
  direct_url: 'https://cdn.example.com/audio/lofi-1.mp3',
  cover_path: null,
  media_kind: 'audio',
  audio_only: true,
  mime_type: 'audio/mpeg',
  duration_seconds: 180,
  is_active: true,
  uploaded_by: null,
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
};

const TRACK_MOV: MusicTrack = {
  id: 'track-2',
  title: 'Rainy Campus Video',
  artist: 'Ambient Lab',
  genre: 'Ambient',
  source_type: 'direct_url',
  storage_path: null,
  direct_url: 'https://cdn.example.com/video/rain.mov',
  cover_path: null,
  media_kind: 'video_audio_only',
  audio_only: true,
  mime_type: 'video/quicktime',
  duration_seconds: 240,
  is_active: true,
  uploaded_by: null,
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
};

function Harness({ label }: { label: string }) {
  const music = useMusic();
  const navigate = useNavigate();

  return (
    <div>
      <div data-testid="route-label">{label}</div>
      <div data-testid="current-track">{music.currentTrack?.title ?? 'none'}</div>
      <div data-testid="is-playing">{String(music.isPlaying)}</div>
      <div data-testid="has-interacted">{String(music.hasUserInteracted)}</div>
      <div data-testid="video-audio-only">{String(music.audioOnlyVideoMode)}</div>
      <div data-testid="shuffle">{String(music.shuffleEnabled)}</div>
      <div data-testid="repeat">{music.repeatMode}</div>
      <div data-testid="current-time">{String(music.currentTime)}</div>
      <div data-testid="volume">{String(music.volume)}</div>
      <div data-testid="is-muted">{String(music.isMuted)}</div>
      <div data-testid="ambient-mix">{JSON.stringify(music.ambientMix)}</div>

      <button onClick={() => void music.playTrack(TRACK_AUDIO, [TRACK_AUDIO, TRACK_MOV])}>
        Play Audio
      </button>
      <button onClick={() => void music.playTrack(TRACK_MOV, [TRACK_AUDIO, TRACK_MOV])}>
        Play MOV
      </button>
      <button onClick={() => void music.nextTrack()}>Next</button>
      <button onClick={() => void music.prevTrack()}>Prev</button>
      <button onClick={() => music.toggleShuffle()}>Shuffle</button>
      <button onClick={() => music.cycleRepeatMode()}>Repeat</button>
      <button onClick={() => music.setVolume(0.35)}>Set Volume</button>
      <button onClick={() => music.toggleMute()}>Toggle Mute</button>
      <button onClick={() => void music.toggleAmbient('amb-rain')}>Toggle Rain</button>
      <button onClick={() => navigate(label === 'dashboard' ? '/workspace' : '/dashboard')}>
        Navigate
      </button>
    </div>
  );
}

function renderWithProviders() {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <ToastProvider>
        <MusicProvider>
          <Routes>
            <Route path="/dashboard" element={<Harness label="dashboard" />} />
            <Route path="/workspace" element={<Harness label="workspace" />} />
          </Routes>
        </MusicProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('MusicContext — app-level persistence, autoplay guard, video audio-only & playlist controls', () => {
  beforeEach(() => {
    mockState.tracks = [TRACK_AUDIO, TRACK_MOV];
    mockState.ambientSounds = [
      {
        id: 'amb-rain',
        name: 'Mưa rơi',
        category: 'Nature',
        source_type: 'direct_url',
        storage_path: null,
        direct_url: 'https://cdn.example.com/ambient/rain.mp3',
        icon: 'CloudRain',
        is_active: true,
        created_at: '2026-10-01T00:00:00Z',
        updated_at: '2026-10-01T00:00:00Z',
      },
    ];
    mockState.prefs = null;
    mockState.fromCalls = [];
    mockState.upsertMock.mockClear();
  });

  it('restores saved track and position_seconds on loadedmetadata WITHOUT auto-playing', async () => {
    mockState.prefs = {
      user_id: 'student-1',
      current_track_id: TRACK_AUDIO.id,
      current_playlist_id: null,
      volume: 0.75,
      is_muted: false,
      shuffle_enabled: true,
      repeat_mode: 'all',
      position_seconds: 42,
      ambient_mix: {},
      updated_at: '2026-10-01T00:00:00Z',
    };

    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play');
    const { container } = renderWithProviders();

    await waitFor(() => {
      expect(screen.getByTestId('current-track')).toHaveTextContent('Lofi Kinh tế 1');
    });

    // Never auto-plays on mount/restore
    expect(playSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('is-playing')).toHaveTextContent('false');
    expect(screen.getByTestId('has-interacted')).toHaveTextContent('false');
    expect(screen.getByTestId('shuffle')).toHaveTextContent('true');
    expect(screen.getByTestId('repeat')).toHaveTextContent('all');

    const audioEl = container.querySelector('audio') as HTMLAudioElement;
    const videoEl = container.querySelector('video') as HTMLVideoElement;
    expect(audioEl).not.toBeNull();
    expect(videoEl).not.toBeNull();
    expect(audioEl.getAttribute('crossorigin')).toBeNull();
    expect(videoEl.getAttribute('crossorigin')).toBeNull();

    Object.defineProperty(audioEl, 'duration', { configurable: true, value: 180 });
    fireEvent.loadedMetadata(audioEl);

    expect(audioEl.currentTime).toBe(42);
    expect(screen.getByTestId('current-time')).toHaveTextContent('42');
    expect(playSpy).not.toHaveBeenCalled();
  });

  it('persists playing state across route transitions and handles audio-only video + playlist controls', async () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const { container } = renderWithProviders();

    await waitFor(() => {
      expect(screen.getByTestId('route-label')).toHaveTextContent('dashboard');
    });

    // Play audio track after explicit user click
    await act(async () => {
      fireEvent.click(screen.getByText('Play Audio'));
    });

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('current-track')).toHaveTextContent('Lofi Kinh tế 1');
    expect(screen.getByTestId('is-playing')).toHaveTextContent('true');
    expect(screen.getByTestId('video-audio-only')).toHaveTextContent('false');

    // Navigate to /workspace -> MusicContext stays mounted & keeps playing
    act(() => {
      fireEvent.click(screen.getByText('Navigate'));
    });
    expect(screen.getByTestId('route-label')).toHaveTextContent('workspace');
    expect(screen.getByTestId('current-track')).toHaveTextContent('Lofi Kinh tế 1');
    expect(screen.getByTestId('is-playing')).toHaveTextContent('true');

    // Next track moves to .mov track -> activates audioOnlyVideoMode on hidden <video>
    await act(async () => {
      fireEvent.click(screen.getByText('Next'));
    });
    expect(screen.getByTestId('current-track')).toHaveTextContent('Rainy Campus Video');
    expect(screen.getByTestId('video-audio-only')).toHaveTextContent('true');
    const videoEl = container.querySelector('video') as HTMLVideoElement;
    expect(videoEl).toHaveClass('hidden');
    expect(videoEl.src).toContain('rain.mov');

    // Toggle repeat & shuffle
    fireEvent.click(screen.getByText('Repeat'));
    expect(screen.getByTestId('repeat')).toHaveTextContent('all');
    fireEvent.click(screen.getByText('Repeat'));
    expect(screen.getByTestId('repeat')).toHaveTextContent('one');
    fireEvent.click(screen.getByText('Shuffle'));
    expect(screen.getByTestId('shuffle')).toHaveTextContent('true');
    fireEvent.click(screen.getByText('Shuffle'));
    expect(screen.getByTestId('shuffle')).toHaveTextContent('false');

    // Prev returns to audio track
    await act(async () => {
      fireEvent.click(screen.getByText('Prev'));
    });
    expect(screen.getByTestId('current-track')).toHaveTextContent('Lofi Kinh tế 1');
    expect(screen.getByTestId('video-audio-only')).toHaveTextContent('false');
  });

  it('does not re-fetch music_tracks or ambient_sounds on volume/mute changes and resets hydrated ambient enabled=false', async () => {
    mockState.prefs = {
      user_id: 'student-1',
      current_track_id: null,
      current_playlist_id: null,
      volume: 0.6,
      is_muted: false,
      shuffle_enabled: false,
      repeat_mode: 'off',
      position_seconds: 0,
      ambient_mix: {
        'amb-rain': { volume: 0.8, enabled: true },
      },
      updated_at: '2026-10-01T00:00:00Z',
    };

    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    renderWithProviders();

    await waitFor(() => {
      expect(screen.getByTestId('ambient-mix')).toHaveTextContent('"amb-rain":{"volume":0.8,"enabled":false}');
    });

    const initialLibraryCalls = mockState.fromCalls.filter(
      (t) => t === 'music_tracks' || t === 'ambient_sounds'
    ).length;
    expect(initialLibraryCalls).toBe(2);

    act(() => {
      fireEvent.click(screen.getByText('Set Volume'));
      fireEvent.click(screen.getByText('Toggle Mute'));
      fireEvent.click(screen.getByText('Toggle Mute'));
    });

    expect(screen.getByTestId('volume')).toHaveTextContent('0.35');
    expect(screen.getByTestId('is-muted')).toHaveTextContent('false');

    const postVolumeLibraryCalls = mockState.fromCalls.filter(
      (t) => t === 'music_tracks' || t === 'ambient_sounds'
    ).length;
    expect(postVolumeLibraryCalls).toBe(initialLibraryCalls);

    // First user click on Toggle Rain cleanly enables playback while preserving volume 0.8
    await act(async () => {
      fireEvent.click(screen.getByText('Toggle Rain'));
    });

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('ambient-mix')).toHaveTextContent('"amb-rain":{"volume":0.8,"enabled":true}');
  });
});
