import type { MediaKind } from '@/types/domain';

const EXTERNAL_PLATFORM_HOSTS: Array<{ suffix: string; platform: string }> = [
  { suffix: 'music.youtube.com', platform: 'YouTube Music' },
  { suffix: 'm.youtube.com', platform: 'YouTube' },
  { suffix: 'youtube.com', platform: 'YouTube' },
  { suffix: 'youtu.be', platform: 'YouTube' },
  { suffix: 'open.spotify.com', platform: 'Spotify' },
  { suffix: 'spotify.link', platform: 'Spotify' },
  { suffix: 'soundcloud.com', platform: 'SoundCloud' },
  { suffix: 'music.apple.com', platform: 'Apple Music' },
  { suffix: 'zingmp3.vn', platform: 'Zing MP3' },
  { suffix: 'nhaccuatui.com', platform: 'NhacCuaTui' },
  { suffix: 'tiktok.com', platform: 'TikTok' },
];

const VIDEO_EXTENSIONS = new Set(['mp4', 'mov', 'm4v', 'webm', 'ogv']);
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'oga', 'flac', 'aac', 'm4a', 'opus', 'weba']);

export type MediaClassification =
  | {
      valid: false;
      kind: 'invalid_url';
      playableDirectly: false;
      reason: string;
    }
  | {
      valid: false;
      kind: 'external_platform';
      platform: string;
      playableDirectly: false;
      reason: string;
    }
  | {
      valid: true;
      kind: 'direct_candidate';
      normalizedUrl: string;
      extensionHint: string | null;
      playableDirectly: true;
    };

export interface MediaProbeResult {
  ok: boolean;
  mimeHint: string | null;
  mediaKind: MediaKind;
  durationSeconds: number | null;
  hasAudio: boolean;
  corsReadable: boolean;
  errorMessage?: string;
}

function matchExternalPlatform(hostname: string): string | null {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  for (const entry of EXTERNAL_PLATFORM_HOSTS) {
    if (host === entry.suffix || host.endsWith(`.${entry.suffix}`)) {
      return entry.platform;
    }
  }
  return null;
}

function extractExtensionHint(pathname: string): string | null {
  const lastSegment = pathname.split('/').pop() ?? '';
  const dotIdx = lastSegment.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === lastSegment.length - 1) {
    return null;
  }
  const ext = lastSegment.slice(dotIdx + 1).toLowerCase();
  return ext.length <= 8 ? ext : null;
}

export function classifyMediaUrl(rawUrl: string): MediaClassification {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      kind: 'invalid_url',
      playableDirectly: false,
      reason: 'Vui lòng nhập đường dẫn URL.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      kind: 'invalid_url',
      playableDirectly: false,
      reason: 'Đường dẫn URL không hợp lệ.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      kind: 'invalid_url',
      playableDirectly: false,
      reason: 'Chỉ hỗ trợ giao thức http:// hoặc https://.',
    };
  }

  const platform = matchExternalPlatform(parsed.hostname);
  if (platform) {
    return {
      valid: false,
      kind: 'external_platform',
      platform,
      playableDirectly: false,
      reason: `Liên kết thuộc nền tảng ${platform} không phải Direct Media URL và không thể phát trực tiếp trong trình phát HTML5.`,
    };
  }

  const extensionHint = extractExtensionHint(parsed.pathname);

  return {
    valid: true,
    kind: 'direct_candidate',
    normalizedUrl: parsed.toString(),
    extensionHint,
    playableDirectly: true,
  };
}

function probeElement(
  tagName: 'audio' | 'video',
  url: string,
  timeoutMs: number
): Promise<{
  ok: boolean;
  durationSeconds: number | null;
  errorMessage?: string;
}> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve({
        ok: false,
        durationSeconds: null,
        errorMessage: 'Môi trường hiện tại không hỗ trợ phần tử HTML5 media.',
      });
      return;
    }

    const el = document.createElement(tagName);
    el.preload = 'metadata';
    if (tagName === 'video') {
      (el as HTMLVideoElement).playsInline = true;
    }

    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        ok: false,
        durationSeconds: null,
        errorMessage: 'Hết thời gian kiểm tra khả năng phát media.',
      });
    }, timeoutMs);

    const cleanup = () => {
      clearTimeout(timer);
      el.removeEventListener('loadedmetadata', onLoaded);
      el.removeEventListener('canplay', onLoaded);
      el.removeEventListener('error', onError);
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        // Ignore cleanup errors in non-browser DOM implementations
      }
    };

    const onLoaded = () => {
      if (settled) return;
      settled = true;
      const duration = Number.isFinite(el.duration) && el.duration > 0 ? Math.round(el.duration) : null;
      cleanup();
      resolve({
        ok: true,
        durationSeconds: duration,
      });
    };

    const onError = () => {
      if (settled) return;
      settled = true;
      const mediaErr = el.error;
      const msg =
        mediaErr?.code === 4
          ? 'Định dạng hoặc nguồn media không được trình duyệt hỗ trợ.'
          : mediaErr?.code === 2
            ? 'Lỗi mạng khi tải luồng media.'
            : 'Không thể tải metadata từ đường dẫn media.';
      cleanup();
      resolve({
        ok: false,
        durationSeconds: null,
        errorMessage: msg,
      });
    };

    el.addEventListener('loadedmetadata', onLoaded);
    el.addEventListener('canplay', onLoaded);
    el.addEventListener('error', onError);
    el.src = url;
    try {
      el.load();
    } catch {
      // Some environments auto-load on src assignment
    }
  });
}

export async function probeDirectMediaPlayability(
  rawUrl: string,
  timeoutMs = 8000
): Promise<MediaProbeResult> {
  const classification = classifyMediaUrl(rawUrl);
  if (!classification.valid) {
    return {
      ok: false,
      mimeHint: null,
      mediaKind: 'audio',
      durationSeconds: null,
      hasAudio: false,
      corsReadable: false,
      errorMessage: classification.reason,
    };
  }

  const targetUrl = classification.normalizedUrl;
  let mimeHint: string | null = null;
  let corsReadable = false;

  if (typeof fetch === 'function') {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const headTimer = setTimeout(() => controller?.abort(), Math.min(4000, timeoutMs));
    try {
      const response = await fetch(targetUrl, {
        method: 'HEAD',
        signal: controller?.signal,
      });
      corsReadable = true;
      const ct = response.headers.get('content-type');
      if (ct) {
        mimeHint = ct.split(';')[0].trim().toLowerCase();
      }
      if (!response.ok && response.status !== 405) {
        clearTimeout(headTimer);
        return {
          ok: false,
          mimeHint,
          mediaKind: 'audio',
          durationSeconds: null,
          hasAudio: false,
          corsReadable: true,
          errorMessage: `Máy chủ trả về mã lỗi HTTP ${response.status}.`,
        };
      }
    } catch {
      // CORS blocks or HEAD disabled — continue with direct HTML5 element probe
      corsReadable = false;
    } finally {
      clearTimeout(headTimer);
    }
  }

  const ext = classification.extensionHint;
  const preferVideo =
    (mimeHint !== null && mimeHint.startsWith('video/')) ||
    (ext !== null && VIDEO_EXTENSIONS.has(ext));

  if (preferVideo) {
    const videoRes = await probeElement('video', targetUrl, timeoutMs);
    return {
      ok: videoRes.ok,
      mimeHint: mimeHint ?? (ext ? `video/${ext === 'mov' ? 'quicktime' : ext}` : null),
      mediaKind: 'video_audio_only',
      durationSeconds: videoRes.durationSeconds,
      hasAudio: videoRes.ok,
      corsReadable,
      errorMessage: videoRes.errorMessage,
    };
  }

  const audioRes = await probeElement('audio', targetUrl, timeoutMs);
  if (audioRes.ok) {
    return {
      ok: true,
      mimeHint: mimeHint ?? (ext && AUDIO_EXTENSIONS.has(ext) ? `audio/${ext}` : null),
      mediaKind: 'audio',
      durationSeconds: audioRes.durationSeconds,
      hasAudio: true,
      corsReadable,
    };
  }

  // Fallback to <video> for extensionless CDN streams serving video/mp4 or video/quicktime
  const fallbackVideoRes = await probeElement('video', targetUrl, timeoutMs);
  if (fallbackVideoRes.ok) {
    return {
      ok: true,
      mimeHint: mimeHint ?? 'video/mp4',
      mediaKind: 'video_audio_only',
      durationSeconds: fallbackVideoRes.durationSeconds,
      hasAudio: true,
      corsReadable,
    };
  }

  return {
    ok: false,
    mimeHint,
    mediaKind: 'audio',
    durationSeconds: null,
    hasAudio: false,
    corsReadable,
    errorMessage:
      audioRes.errorMessage ??
      fallbackVideoRes.errorMessage ??
      'Không thể phát đường dẫn media này.',
  };
}
