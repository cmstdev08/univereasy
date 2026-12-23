import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.46.1';
import { AppError } from './errors.ts';

interface RateLimitResult {
  allowed: boolean;
  current_count: number;
  remaining: number;
  reset_at: string;
}

export async function enforceRateLimit(
  supabaseAdminClient: SupabaseClient,
  userId: string,
  action: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const rateKey = `${userId}:${action}`;

  const { data, error } = await supabaseAdminClient.rpc('check_rate_limit', {
    p_rate_key: rateKey,
    p_max_requests: maxRequests,
    p_window_seconds: windowSeconds,
  });

  if (error || !data) {
    throw new AppError(500, 'RATE_LIMIT_ERROR', 'Không thể kiểm tra giới hạn tần suất yêu cầu.');
  }

  const result = data as RateLimitResult;
  if (!result.allowed) {
    throw new AppError(
      429,
      'RATE_LIMITED',
      'Bạn đã gửi quá nhiều yêu cầu trong thời gian ngắn. Vui lòng chờ một lát rồi thử lại.'
    );
  }

  return result;
}
