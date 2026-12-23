export type UploadCategory =
  | 'document'
  | 'music'
  | 'ambient'
  | 'cover'
  | 'avatar'
  | 'question_image'
  | 'note_attachment'
  | 'import';

export interface FileValidationResult {
  valid: boolean;
  ext: string;
  mime: string;
  sizeBytes: number;
  detectedType?: string;
  error?: string;
}

interface CategoryRule {
  maxSizeBytes: number;
  allowedExts: Set<string>;
}

const MB = 1024 * 1024;

const CATEGORY_RULES: Record<UploadCategory, CategoryRule> = {
  document: {
    maxSizeBytes: 25 * MB,
    allowedExts: new Set(['pdf', 'docx', 'pptx', 'xlsx', 'txt', 'md', 'png', 'jpg', 'jpeg']),
  },
  music: {
    maxSizeBytes: 50 * MB,
    allowedExts: new Set(['mp3', 'wav', 'ogg', 'flac', 'mp4', 'mov', 'webm']),
  },
  ambient: {
    maxSizeBytes: 25 * MB,
    allowedExts: new Set(['mp3', 'wav', 'ogg', 'flac']),
  },
  cover: {
    maxSizeBytes: 5 * MB,
    allowedExts: new Set(['png', 'jpg', 'jpeg', 'webp']),
  },
  avatar: {
    maxSizeBytes: 5 * MB,
    allowedExts: new Set(['png', 'jpg', 'jpeg', 'webp']),
  },
  question_image: {
    maxSizeBytes: 5 * MB,
    allowedExts: new Set(['png', 'jpg', 'jpeg']),
  },
  note_attachment: {
    maxSizeBytes: 5 * MB,
    allowedExts: new Set(['png', 'jpg', 'jpeg']),
  },
  import: {
    maxSizeBytes: 10 * MB,
    allowedExts: new Set(['xlsx', 'csv', 'json']),
  },
};

const EXPECTED_MIMES: Record<string, string[]> = {
  pdf: ['application/pdf'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip'],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip'],
  txt: ['text/plain'],
  md: ['text/markdown', 'text/plain', 'text/x-markdown'],
  csv: ['text/csv', 'application/vnd.ms-excel', 'text/plain'],
  json: ['application/json', 'text/json', 'text/plain'],
  mp3: ['audio/mpeg', 'audio/mp3'],
  wav: ['audio/wav', 'audio/wave', 'audio/x-wav'],
  ogg: ['audio/ogg', 'application/ogg'],
  flac: ['audio/flac', 'audio/x-flac'],
  mp4: ['video/mp4', 'audio/mp4'],
  mov: ['video/quicktime'],
  webm: ['video/webm', 'audio/webm'],
};

async function readLeadingBytes(file: File, length = 16): Promise<Uint8Array> {
  const slice = file.slice(0, length);
  if (typeof slice.arrayBuffer === 'function') {
    const buf = await slice.arrayBuffer();
    return new Uint8Array(buf);
  }
  const buf = await new Response(slice).arrayBuffer();
  return new Uint8Array(buf);
}

function matchesPrefix(bytes: Uint8Array, prefix: number[], offset = 0): boolean {
  if (bytes.length < offset + prefix.length) return false;
  return prefix.every((val, idx) => bytes[offset + idx] === val);
}

const TEXT_EXTENSIONS = new Set(['txt', 'md', 'csv', 'json']);

function isLikelyUtf8Text(bytes: Uint8Array, isTruncated = false): boolean {
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] === 0x00) {
      return false;
    }
  }

  let checkEnd = bytes.length;
  if (isTruncated && bytes.length > 0) {
    for (let i = bytes.length - 1; i >= Math.max(0, bytes.length - 3); i -= 1) {
      const b = bytes[i];
      if (b < 0x80) break;
      if ((b & 0xc0) === 0xc0) {
        const expectedLen =
          (b & 0xe0) === 0xc0 ? 2 : (b & 0xf0) === 0xe0 ? 3 : (b & 0xf8) === 0xf0 ? 4 : 1;
        if (bytes.length - i < expectedLen) {
          checkEnd = i;
        }
        break;
      }
    }
  }

  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, checkEnd));
    return true;
  } catch {
    return false;
  }
}

function verifyMagicBytes(
  ext: string,
  bytes: Uint8Array,
  isTruncated = false
): { ok: boolean; detectedType?: string } {
  if (bytes.length === 0) {
    return { ok: false };
  }

  switch (ext) {
    case 'pdf':
      // %PDF
      return { ok: matchesPrefix(bytes, [0x25, 0x50, 0x44, 0x46]), detectedType: 'pdf' };
    case 'png':
      return { ok: matchesPrefix(bytes, [0x89, 0x50, 0x4e, 0x47]), detectedType: 'png' };
    case 'jpg':
    case 'jpeg':
      return { ok: matchesPrefix(bytes, [0xff, 0xd8, 0xff]), detectedType: 'jpeg' };
    case 'webp':
      return {
        ok:
          matchesPrefix(bytes, [0x52, 0x49, 0x46, 0x46]) &&
          matchesPrefix(bytes, [0x57, 0x45, 0x42, 0x50], 8),
        detectedType: 'webp',
      };
    case 'docx':
    case 'pptx':
    case 'xlsx':
      // ZIP PK\x03\x04
      return { ok: matchesPrefix(bytes, [0x50, 0x4b, 0x03, 0x04]), detectedType: 'zip-office' };
    case 'mp3': {
      const isId3 = matchesPrefix(bytes, [0x49, 0x44, 0x33]);
      const isMpegFrame = bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
      return { ok: isId3 || isMpegFrame, detectedType: 'mp3' };
    }
    case 'wav':
      return {
        ok:
          matchesPrefix(bytes, [0x52, 0x49, 0x46, 0x46]) &&
          matchesPrefix(bytes, [0x57, 0x41, 0x56, 0x45], 8),
        detectedType: 'wav',
      };
    case 'ogg':
      // OggS
      return { ok: matchesPrefix(bytes, [0x4f, 0x67, 0x67, 0x53]), detectedType: 'ogg' };
    case 'flac':
      // fLaC
      return { ok: matchesPrefix(bytes, [0x66, 0x4c, 0x61, 0x43]), detectedType: 'flac' };
    case 'mp4':
    case 'mov':
      // ftyp at offset 4, or moov/mdat/wide/free for legacy QuickTime MOV
      return {
        ok:
          matchesPrefix(bytes, [0x66, 0x74, 0x79, 0x70], 4) ||
          matchesPrefix(bytes, [0x6d, 0x6f, 0x6f, 0x76], 4) ||
          matchesPrefix(bytes, [0x77, 0x69, 0x64, 0x65], 4) ||
          matchesPrefix(bytes, [0x6d, 0x64, 0x61, 0x74], 4),
        detectedType: ext,
      };
    case 'webm':
      return { ok: matchesPrefix(bytes, [0x1a, 0x45, 0xdf, 0xa3]), detectedType: 'webm' };
    case 'txt':
    case 'md':
    case 'csv':
    case 'json':
      return { ok: isLikelyUtf8Text(bytes, isTruncated), detectedType: 'text' };
    default:
      return { ok: false };
  }
}

export async function validateUploadFile(
  file: File,
  category: UploadCategory
): Promise<FileValidationResult> {
  const rule = CATEGORY_RULES[category];
  const fileName = file.name.trim();
  const dotIdx = fileName.lastIndexOf('.');
  const ext = dotIdx > 0 ? fileName.slice(dotIdx + 1).toLowerCase() : '';
  const mime = (file.type || '').toLowerCase();

  if (!ext || !rule.allowedExts.has(ext)) {
    return {
      valid: false,
      ext,
      mime,
      sizeBytes: file.size,
      error: `Định dạng .${ext || 'không xác định'} không được phép cho mục này.`,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      ext,
      mime,
      sizeBytes: file.size,
      error: 'Tệp tin rỗng (0 byte).',
    };
  }

  if (file.size > rule.maxSizeBytes) {
    const maxMb = Math.round(rule.maxSizeBytes / MB);
    return {
      valid: false,
      ext,
      mime,
      sizeBytes: file.size,
      error: `Dung lượng tệp vượt quá giới hạn ${maxMb} MB.`,
    };
  }

  // Some browsers leave file.type empty for .md / .flac / .mov; only reject when browser provides a conflicting MIME
  const allowedMimes = EXPECTED_MIMES[ext] ?? [];
  if (mime && mime !== 'application/octet-stream' && allowedMimes.length > 0 && !allowedMimes.includes(mime)) {
    return {
      valid: false,
      ext,
      mime,
      sizeBytes: file.size,
      error: `MIME type "${mime}" không khớp với phần mở rộng .${ext}.`,
    };
  }

  const readLength = TEXT_EXTENSIONS.has(ext) ? 4096 : 16;
  const leadingBytes = await readLeadingBytes(file, readLength);
  const magic = verifyMagicBytes(ext, leadingBytes, file.size > leadingBytes.length);
  if (!magic.ok) {
    return {
      valid: false,
      ext,
      mime,
      sizeBytes: file.size,
      error: `Nội dung tệp (chữ ký file) không khớp với định dạng .${ext}.`,
    };
  }

  const normalizedMime =
    ext === 'md'
      ? 'text/markdown'
      : mime || allowedMimes[0] || 'application/octet-stream';

  return {
    valid: true,
    ext,
    mime: normalizedMime,
    sizeBytes: file.size,
    detectedType: magic.detectedType,
  };
}
