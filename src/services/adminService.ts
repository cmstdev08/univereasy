import { FunctionsHttpError } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './supabase';
import type {
  AdminActivityLog,
  AuditLog,
  Profile,
  SecurityEvent,
  UserRole,
} from '@/types/domain';

export class AdminServiceError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 403) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export type AdminActionPayload =
  | { action: 'update_user_role'; targetUserId: string; role: UserRole }
  | { action: 'toggle_user_suspension'; targetUserId: string; isSuspended: boolean }
  | { action: 'enforce_user_mfa'; targetUserId: string; mfaEnforced: boolean }
  | { action: 'approve_ai_questions'; questionIds: string[] }
  | { action: 'archive_questions'; questionIds: string[] }
  | { action: 'audit_summary'; limit?: number };

export interface AdminAuditSummaryResponse {
  metrics: {
    pendingAiQuestions: number;
    suspendedUsers: number;
    openErrorReports: number;
  };
  auditLogs: AuditLog[];
  securityEvents: SecurityEvent[];
  adminActivityLogs: AdminActivityLog[];
}

async function invokeAdminAction<TResponse>(
  payload: AdminActionPayload
): Promise<TResponse> {
  if (!isSupabaseConfigured) {
    throw new AdminServiceError(
      'SUPABASE_NOT_CONFIGURED',
      'Supabase chưa được cấu hình biến môi trường.',
      503
    );
  }

  const { data, error } = await supabase.functions.invoke<TResponse>('admin-actions', {
    body: payload,
  });

  if (error) {
    if (error instanceof FunctionsHttpError && error.context instanceof Response) {
      const status = error.context.status;
      try {
        const json = (await error.context.clone().json()) as {
          error?: { code?: string; message?: string };
        };
        throw new AdminServiceError(
          json?.error?.code || 'ADMIN_ACTION_FAILED',
          json?.error?.message || 'Thao tác quản trị không thành công.',
          status
        );
      } catch (inner) {
        if (inner instanceof AdminServiceError) throw inner;
        throw new AdminServiceError(
          status === 403 ? 'MFA_REQUIRED' : 'ADMIN_ACTION_FAILED',
          status === 403
            ? 'Yêu cầu xác thực MFA (AAL2) với quyền Quản trị viên.'
            : 'Không thể thực hiện thao tác quản trị.',
          status
        );
      }
    }
    throw new AdminServiceError('ADMIN_ACTION_FAILED', error.message);
  }

  if (!data) {
    throw new AdminServiceError('EMPTY_RESPONSE', 'Máy chủ không trả về dữ liệu.', 500);
  }

  return data;
}

export async function listAllProfilesForAdmin(search?: string): Promise<Profile[]> {
  if (!isSupabaseConfigured) return [];
  let query = supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (search?.trim()) {
    const q = search.trim();
    query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,student_code.ilike.%${q}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listAuditLogs(limit = 50): Promise<AuditLog[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listSecurityEvents(limit = 50): Promise<SecurityEvent[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('security_events')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listAdminActivityLogs(limit = 50): Promise<AdminActivityLog[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('admin_activity_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return data ?? [];
}

export function adminUpdateUserRole(
  targetUserId: string,
  role: UserRole
): Promise<{ profile: Profile }> {
  return invokeAdminAction<{ profile: Profile }>({
    action: 'update_user_role',
    targetUserId,
    role,
  });
}

export function adminToggleUserSuspension(
  targetUserId: string,
  isSuspended: boolean
): Promise<{ profile: Profile }> {
  return invokeAdminAction<{ profile: Profile }>({
    action: 'toggle_user_suspension',
    targetUserId,
    isSuspended,
  });
}

export function adminEnforceUserMfa(
  targetUserId: string,
  mfaEnforced: boolean
): Promise<{ profile: Profile }> {
  return invokeAdminAction<{ profile: Profile }>({
    action: 'enforce_user_mfa',
    targetUserId,
    mfaEnforced,
  });
}

export function adminApproveAiQuestions(
  questionIds: string[]
): Promise<{ approvedCount: number; questionIds: string[] }> {
  return invokeAdminAction<{ approvedCount: number; questionIds: string[] }>({
    action: 'approve_ai_questions',
    questionIds,
  });
}

export function adminArchiveQuestions(
  questionIds: string[]
): Promise<{ archivedCount: number; questionIds: string[] }> {
  return invokeAdminAction<{ archivedCount: number; questionIds: string[] }>({
    action: 'archive_questions',
    questionIds,
  });
}

export function fetchAdminAuditSummary(
  limit = 25
): Promise<AdminAuditSummaryResponse> {
  return invokeAdminAction<AdminAuditSummaryResponse>({
    action: 'audit_summary',
    limit,
  });
}
