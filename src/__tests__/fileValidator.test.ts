import { describe, expect, it } from 'vitest';
import { validateUploadFile, type UploadCategory } from '@/utils/fileValidator';

function makeFile(
  bytes: number[] | string,
  name: string,
  type: string,
  overrideSize?: number
): File {
  const data =
    typeof bytes === 'string'
      ? new TextEncoder().encode(bytes)
      : new Uint8Array(bytes);
  const file = new File([data], name, { type });
  if (overrideSize !== undefined) {
    Object.defineProperty(file, 'size', { value: overrideSize });
  }
  return file;
}

describe('fileValidator — extension, MIME, size & magic-byte checks', () => {
  it.each<[string, string, UploadCategory, number[] | string, string]>([
    ['lecture.pdf', 'application/pdf', 'document', [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37], 'pdf'],
    ['diagram.png', 'image/png', 'document', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'png'],
    ['photo.jpg', 'image/jpeg', 'avatar', [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10], 'jpeg'],
    [
      'syllabus.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'document',
      [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00],
      'zip-office',
    ],
    [
      'slides.pptx',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'document',
      [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00],
      'zip-office',
    ],
    [
      'bank.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'import',
      [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00],
      'zip-office',
    ],
    ['lofi-id3.mp3', 'audio/mpeg', 'music', [0x49, 0x44, 0x33, 0x03, 0x00], 'mp3'],
    ['lofi-frame.mp3', 'audio/mpeg', 'music', [0xff, 0xfb, 0x90, 0x64], 'mp3'],
    [
      'rain.wav',
      'audio/wav',
      'ambient',
      [0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45],
      'wav',
    ],
    ['forest.ogg', 'audio/ogg', 'ambient', [0x4f, 0x67, 0x67, 0x53, 0x00], 'ogg'],
    ['cafe.flac', 'audio/flac', 'music', [0x66, 0x4c, 0x61, 0x43, 0x00], 'flac'],
    [
      'study.mp4',
      'video/mp4',
      'music',
      [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32],
      'mp4',
    ],
    [
      'clip.mov',
      'video/quicktime',
      'music',
      [0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20],
      'mov',
    ],
    ['notes.txt', 'text/plain', 'document', 'Kinh tế vi mô — Chương 1: Cung và Cầu', 'text'],
    ['summary.md', 'text/markdown', 'document', '# Quản trị học\nNội dung trọng tâm', 'text'],
  ])('accepts valid %s (%s) in category %s', async (name, mime, category, bytes, expectedType) => {
    const file = makeFile(bytes, name, mime);
    const res = await validateUploadFile(file, category);
    expect(res.valid).toBe(true);
    expect(res.detectedType).toBe(expectedType);
  });

  it('rejects spoofed files (EXE MZ header or JS script renamed to .pdf / .png)', async () => {
    // Windows PE executable (MZ) renamed to .pdf
    const fakePdfExe = makeFile([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00], 'malware.pdf', 'application/pdf');
    const pdfRes = await validateUploadFile(fakePdfExe, 'document');
    expect(pdfRes.valid).toBe(false);
    expect(pdfRes.error).toContain('chữ ký file');

    // HTML/JS script renamed to .png
    const fakePngScript = makeFile('<script>alert(1)</script>', 'xss.png', 'image/png');
    const pngRes = await validateUploadFile(fakePngScript, 'question_image');
    expect(pngRes.valid).toBe(false);

    // Binary file with null bytes renamed to .txt
    const binaryTxt = makeFile([0x4d, 0x5a, 0x00, 0x00], 'binary.txt', 'text/plain');
    const txtRes = await validateUploadFile(binaryTxt, 'document');
    expect(txtRes.valid).toBe(false);
  });

  it('rejects disallowed extensions, conflicting MIME types, empty files, and oversized files', async () => {
    const badExt = makeFile([0x4d, 0x5a], 'app.exe', 'application/x-msdownload');
    expect((await validateUploadFile(badExt, 'document')).valid).toBe(false);

    const wrongCategoryExt = makeFile(
      [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70],
      'video.mp4',
      'video/mp4'
    );
    expect((await validateUploadFile(wrongCategoryExt, 'ambient')).valid).toBe(false);

    const conflictingMime = makeFile([0x25, 0x50, 0x44, 0x46], 'doc.pdf', 'image/png');
    expect((await validateUploadFile(conflictingMime, 'document')).valid).toBe(false);

    const emptyFile = makeFile([], 'empty.pdf', 'application/pdf');
    expect((await validateUploadFile(emptyFile, 'document')).valid).toBe(false);

    const oversizedAvatar = makeFile(
      [0x89, 0x50, 0x4e, 0x47],
      'huge.png',
      'image/png',
      6 * 1024 * 1024
    );
    const sizeRes = await validateUploadFile(oversizedAvatar, 'avatar');
    expect(sizeRes.valid).toBe(false);
    expect(sizeRes.error).toContain('5 MB');
  });

  it('accepts .md with text/x-markdown and normalizes mime to text/markdown', async () => {
    const mdFile = makeFile('# Chương 1\nKhái niệm quản trị học', 'notes.md', 'text/x-markdown');
    const res = await validateUploadFile(mdFile, 'document');
    expect(res.valid).toBe(true);
    expect(res.detectedType).toBe('text');
    expect(res.mime).toBe('text/markdown');
  });

  it('rejects invalid UTF-8 bytes without null bytes renamed to .txt (including past first 16 bytes)', async () => {
    const invalidLeadingUtf8 = makeFile([0xff, 0xfe, 0xc3, 0x28, 0x80, 0x81], 'bad-utf8.txt', 'text/plain');
    const leadingRes = await validateUploadFile(invalidLeadingUtf8, 'document');
    expect(leadingRes.valid).toBe(false);
    expect(leadingRes.error).toContain('chữ ký file');

    // Valid ASCII in first 20 bytes, invalid UTF-8 bytes afterwards without any 0x00 byte
    const asciiPrefix = Array.from(new TextEncoder().encode('Valid ASCII header!!'));
    const invalidLateUtf8 = makeFile([...asciiPrefix, 0xff, 0xfe, 0x80, 0xc3, 0x28], 'late-bad.txt', 'text/plain');
    const lateRes = await validateUploadFile(invalidLateUtf8, 'document');
    expect(lateRes.valid).toBe(false);
    expect(lateRes.error).toContain('chữ ký file');
  });
});
