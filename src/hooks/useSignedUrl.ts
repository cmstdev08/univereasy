import { useQuery } from '@tanstack/react-query';
import {
  DEFAULT_SIGNED_URL_TTL_SECONDS,
  getSignedUrl,
  getSignedUrls,
  type PrivateBucketName,
} from '@/services/storageService';

export const SIGNED_URL_STALE_TIME_MS = 45 * 60 * 1000; // 45 minutes (< 60m TTL)

export function useSignedUrl(
  bucket: PrivateBucketName,
  path: string | null | undefined,
  ttlSeconds: number = DEFAULT_SIGNED_URL_TTL_SECONDS
) {
  const cleanPath = path?.trim() ?? '';

  return useQuery({
    queryKey: ['signed-url', bucket, cleanPath],
    queryFn: () => getSignedUrl(bucket, cleanPath, ttlSeconds),
    enabled: Boolean(cleanPath),
    staleTime: SIGNED_URL_STALE_TIME_MS,
    gcTime: 55 * 60 * 1000,
    retry: 1,
  });
}

export function useSignedUrls(
  bucket: PrivateBucketName,
  paths: Array<string | null | undefined>,
  ttlSeconds: number = DEFAULT_SIGNED_URL_TTL_SECONDS
) {
  const cleanPaths = Array.from(
    new Set(paths.map((p) => p?.trim() ?? '').filter(Boolean))
  ).sort();

  return useQuery({
    queryKey: ['signed-urls', bucket, cleanPaths],
    queryFn: () => getSignedUrls(bucket, cleanPaths, ttlSeconds),
    enabled: cleanPaths.length > 0,
    staleTime: SIGNED_URL_STALE_TIME_MS,
    gcTime: 55 * 60 * 1000,
    retry: 1,
  });
}
