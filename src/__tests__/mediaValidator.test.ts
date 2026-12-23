import { afterEach, describe, expect, it, vi } from 'vitest';
import { classifyMediaUrl, probeDirectMediaPlayability } from '@/utils/mediaValidator';

describe('mediaValidator — URL classification & direct playability probe', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('classifyMediaUrl', () => {
    it.each([
      ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'YouTube'],
      ['https://youtu.be/dQw4w9WgXcQ', 'YouTube'],
      ['https://m.youtube.com/watch?v=abc', 'YouTube'],
      ['https://music.youtube.com/watch?v=abc', 'YouTube Music'],
      ['https://open.spotify.com/track/12345', 'Spotify'],
      ['https://spotify.link/abcde', 'Spotify'],
      ['https://soundcloud.com/artist/track', 'SoundCloud'],
      ['https://music.apple.com/vn/album/test/123', 'Apple Music'],
      ['https://zingmp3.vn/bai-hat/test/ZW123.html', 'Zing MP3'],
      ['https://www.nhaccuatui.com/bai-hat/test.html', 'NhacCuaTui'],
      ['https://www.tiktok.com/@user/video/12345', 'TikTok'],
    ])('detects external streaming platform %s as %s', (url, expectedPlatform) => {
      const res = classifyMediaUrl(url);
      expect(res.valid).toBe(false);
      expect(res.kind).toBe('external_platform');
      expect(res.playableDirectly).toBe(false);
      if (res.kind === 'external_platform') {
        expect(res.platform).toBe(expectedPlatform);
      }
    });

    it('uses strict hostname suffix matching (does not falsely block lookalike domains)', () => {
      const res = classifyMediaUrl('https://cdn.notyoutube.com/stream/focus-lofi');
      expect(res.valid).toBe(true);
      expect(res.kind).toBe('direct_candidate');
      expect(res.playableDirectly).toBe(true);
    });

    it('allows extensionless direct CDN URLs and extracts extensions when present', () => {
      const extensionless = classifyMediaUrl('https://stream.example.com/audio/123?token=abc');
      expect(extensionless).toMatchObject({
        valid: true,
        kind: 'direct_candidate',
        extensionHint: null,
        playableDirectly: true,
      });

      const withExt = classifyMediaUrl('https://cdn.example.com/tracks/lofi.mov?dl=1');
      expect(withExt).toMatchObject({
        valid: true,
        kind: 'direct_candidate',
        extensionHint: 'mov',
        playableDirectly: true,
      });
    });

    it.each([
      '',
      '   ',
      'not-a-valid-url',
      'javascript:alert(1)',
      'data:audio/mp3;base64,AAAA',
      'file:///C:/music/song.mp3',
    ])('rejects unsafe or malformed URL: %s', (badUrl) => {
      const res = classifyMediaUrl(badUrl);
      expect(res.valid).toBe(false);
      expect(res.kind).toBe('invalid_url');
      expect(res.playableDirectly).toBe(false);
    });
  });

  describe('probeDirectMediaPlayability', () => {
    it('rejects external platform URLs before making any network or DOM calls', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      const res = await probeDirectMediaPlayability('https://www.youtube.com/watch?v=123');
      expect(res.ok).toBe(false);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('probes audio element without setting crossOrigin="anonymous" even when HEAD is blocked by CORS', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('CORS blocked'));

      const createdElements: Array<HTMLAudioElement | HTMLVideoElement> = [];
      const origCreateElement = document.createElement.bind(document);

      vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
        const el = origCreateElement(tagName) as HTMLAudioElement | HTMLVideoElement;
        if (tagName === 'audio' || tagName === 'video') {
          Object.defineProperty(el, 'duration', { configurable: true, value: 184.4 });
          el.load = vi.fn(() => {
            queueMicrotask(() => {
              el.dispatchEvent(new Event('loadedmetadata'));
            });
          });
          createdElements.push(el);
        }
        return el;
      });

      const res = await probeDirectMediaPlayability('https://cdn.example.com/stream/lofi-session');
      expect(res.ok).toBe(true);
      expect(res.corsReadable).toBe(false);
      expect(res.mediaKind).toBe('audio');
      expect(res.durationSeconds).toBe(184);
      expect(res.hasAudio).toBe(true);
      expect(createdElements[0].getAttribute('crossorigin')).toBeNull();
    });

    it('falls back to <video> when extensionless URL fails <audio> but plays in <video> (audio-only mode)', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(null, { status: 200, headers: { 'content-type': 'application/octet-stream' } })
      );

      const origCreateElement = document.createElement.bind(document);
      const tagsCreated: string[] = [];

      vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
        const el = origCreateElement(tagName) as HTMLAudioElement | HTMLVideoElement;
        if (tagName === 'audio') {
          tagsCreated.push('audio');
          el.load = vi.fn(() => {
            queueMicrotask(() => {
              el.dispatchEvent(new Event('error'));
            });
          });
        } else if (tagName === 'video') {
          tagsCreated.push('video');
          Object.defineProperty(el, 'duration', { configurable: true, value: 92 });
          el.load = vi.fn(() => {
            queueMicrotask(() => {
              el.dispatchEvent(new Event('loadedmetadata'));
            });
          });
        }
        return el;
      });

      const res = await probeDirectMediaPlayability('https://cdn.example.com/media/abc123');
      expect(tagsCreated).toEqual(['audio', 'video']);
      expect(res.ok).toBe(true);
      expect(res.mediaKind).toBe('video_audio_only');
      expect(res.durationSeconds).toBe(92);
      expect(res.corsReadable).toBe(true);
    });

    it('returns clear error when HEAD returns 404 or element probe times out', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 404 }));
      const notFoundRes = await probeDirectMediaPlayability('https://cdn.example.com/missing.mp3');
      expect(notFoundRes.ok).toBe(false);
      expect(notFoundRes.errorMessage).toContain('404');

      vi.useFakeTimers();
      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network error'));
      const origCreateElement = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
        const el = origCreateElement(tagName) as HTMLAudioElement | HTMLVideoElement;
        if (tagName === 'audio' || tagName === 'video') {
          el.load = vi.fn(); // never fires events
        }
        return el;
      });

      const probePromise = probeDirectMediaPlayability('https://cdn.example.com/slow.mp3', 200);
      await vi.advanceTimersByTimeAsync(250);
      await vi.advanceTimersByTimeAsync(250);
      const timeoutRes = await probePromise;
      expect(timeoutRes.ok).toBe(false);
      expect(timeoutRes.errorMessage).toBeTruthy();
      vi.useRealTimers();
    });
  });
});
