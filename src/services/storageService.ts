import { isSupabaseConfigured, supabase } from './supabase';
import { validateUploadFile, type FileValidationResult, type UploadCategory } from '@/utils/fileValidator';

export type PrivateBucketName =
  | 'study-materials'
  | 'music'
  | 'ambient-sounds'
  | 'music-covers'
  | 'avatars';

export const DEFAULT_SIGNED_URL_TTL_SECONDS = 3600;

function requireConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase chưa được cấu hình biến môi trường.');
  }
}

export function sanitizeStorageFileName(fileName: string): string {
  const trimmed = fileName.trim();
  const dotIdx = trimmed.lastIndexOf('.');
  const base = dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed;
  const ext = dotIdx > 0 ? trimmed.slice(dotIdx).toLowerCase() : '';
  const safeBase = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  const safeExt = ext.replace(/[^a-z0-9.]/g, '');
  return `${safeBase || 'file'}${safeExt}`;
}

export function buildDocumentStoragePath(userId: string, fileName: string): string {
  const uid = userId.trim();
  if (!uid) throw new Error('Thiếu mã người dùng cho đường dẫn tài liệu.');
  return `documents/${uid}/${Date.now()}-${sanitizeStorageFileName(fileName)}`;
}

export function buildNoteAttachmentPath(userId: string, fileName: string): string {
  const uid = userId.trim();
  if (!uid) throw new Error('Thiếu mã người dùng cho tệp đính kèm ghi chú.');
  return `notes/${uid}/${Date.now()}-${sanitizeStorageFileName(fileName)}`;
}

export function buildQuestionMediaPath(fileName: string): string {
  return `questions/${Date.now()}-${sanitizeStorageFileName(fileName)}`;
}

export function buildAvatarStoragePath(userId: string, fileName: string): string {
  const uid = userId.trim();
  if (!uid) throw new Error('Thiếu mã người dùng cho ảnh đại diện.');
  return `${uid}/${Date.now()}-${sanitizeStorageFileName(fileName)}`;
}

export function buildMusicStoragePath(fileName: string): string {
  return `tracks/${Date.now()}-${sanitizeStorageFileName(fileName)}`;
}

export function buildAmbientStoragePath(fileName: string): string {
  return `ambient/${Date.now()}-${sanitizeStorageFileName(fileName)}`;
}

export function buildCoverStoragePath(fileName: string): string {
  return `covers/${Date.now()}-${sanitizeStorageFileName(fileName)}`;
}

export async function getSignedUrl(
  bucket: PrivateBucketName,
  path: string,
  expiresInSeconds: number = DEFAULT_SIGNED_URL_TTL_SECONDS
): Promise<string> {
  requireConfigured();
  const cleanPath = path.trim();
  if (!cleanPath) {
    throw new Error('Đường dẫn tệp không hợp lệ.');
  }

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(cleanPath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'Không thể tạo liên kết tải tệp bảo mật.');
  }

  return data.signedUrl;
}

export async function getSignedUrls(
  bucket: PrivateBucketName,
  paths: string[],
  expiresInSeconds: number = DEFAULT_SIGNED_URL_TTL_SECONDS
): Promise<Record<string, string>> {
  requireConfigured();
  const uniquePaths = Array.from(new Set(paths.map((p) => p.trim()).filter(Boolean)));
  if (uniquePaths.length === 0) return {};

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrls(uniquePaths, expiresInSeconds);

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo danh sách liên kết tải tệp.');
  }

  const result: Record<string, string> = {};
  for (const item of data) {
    if (item.path && item.signedUrl) {
      result[item.path] = item.signedUrl;
    }
  }
  return result;
}

export interface UploadValidatedFileParams {
  file: File;
  category: UploadCategory;
  bucket: PrivateBucketName;
  path: string;
  upsert?: boolean;
}

export interface UploadValidatedFileResult {
  path: string;
  validation: FileValidationResult;
}

export async function uploadValidatedFile({
  file,
  category,
  bucket,
  path,
  upsert = false,
}: UploadValidatedFileParams): Promise<UploadValidatedFileResult> {
  requireConfigured();

  const validation = await validateUploadFile(file, category);
  if (!validation.valid) {
    throw new Error(validation.error || 'Tệp tin không hợp lệ.');
  }

  const { data, error } = await supabase.storage.from(bucket).upload(path, file, {
    contentType: validation.mime,
    upsert,
    cacheControl: '3600',
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tải tệp lên hệ thống lưu trữ.');
  }

  return {
    path: data.path,
    validation,
  };
}

export async function downloadStorageBlob(
  bucket: PrivateBucketName,
  path: string
): Promise<Blob> {
  requireConfigured();
  const { data, error } = await supabase.storage.from(bucket).download(path);
  if (error || !data) {
    throw new Error(error?.message || 'Không thể tải xuống tệp từ hệ thống lưu trữ.');
  }
  return data;
}

export async function deleteStorageObject(
  bucket: PrivateBucketName,
  path: string
): Promise<void> {
  requireConfigured();
  const cleanPath = path.trim();
  if (!cleanPath) return;

  const { error } = await supabase.storage.from(bucket).remove([cleanPath]);
  if (error) {
    throw new Error(error.message || 'Không thể xóa tệp khỏi hệ thống lưu trữ.');
  }
}
