import { z } from 'https://esm.sh/zod@3.23.8';

export class AppError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function jsonResponse(
  payload: unknown,
  status = 200,
  corsHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

export function errorResponse(
  err: unknown,
  corsHeaders: Record<string, string> = {}
): Response {
  if (err instanceof AppError) {
    return jsonResponse(
      { error: { code: err.code, message: err.message } },
      err.status,
      corsHeaders
    );
  }

  if (err instanceof z.ZodError) {
    const firstIssue = err.issues[0];
    const detail = firstIssue ? `${firstIssue.path.join('.') || 'input'}: ${firstIssue.message}` : 'Dữ liệu đầu vào không hợp lệ.';
    return jsonResponse(
      { error: { code: 'VALIDATION_ERROR', message: `Dữ liệu không hợp lệ (${detail}).` } },
      400,
      corsHeaders
    );
  }

  // Never leak stack traces, env vars, or API keys in logs or HTTP response
  const safeName = err instanceof Error ? err.name : 'UnknownError';
  console.error(`[edge-error] ${safeName}`);

  return jsonResponse(
    {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Đã xảy ra lỗi xử lý trên máy chủ. Vui lòng thử lại sau.',
      },
    },
    500,
    corsHeaders
  );
}
