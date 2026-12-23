import { z } from 'https://esm.sh/zod@3.23.8';
import { getCorsHeaders, handleCors } from '../_shared/cors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';
import { AppError, errorResponse, jsonResponse } from '../_shared/errors.ts';

const AdminActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('update_user_role'),
    targetUserId: z.string().uuid(),
    role: z.enum(['student', 'teacher', 'admin']),
  }),
  z.object({
    action: z.literal('toggle_user_suspension'),
    targetUserId: z.string().uuid(),
    isSuspended: z.boolean(),
  }),
  z.object({
    action: z.literal('enforce_user_mfa'),
    targetUserId: z.string().uuid(),
    mfaEnforced: z.boolean(),
  }),
  z.object({
    action: z.literal('approve_ai_questions'),
    questionIds: z.array(z.string().uuid()).min(1).max(100),
  }),
  z.object({
    action: z.literal('archive_questions'),
    questionIds: z.array(z.string().uuid()).min(1).max(100),
  }),
  z.object({
    action: z.literal('audit_summary'),
    limit: z.number().int().min(5).max(100).default(25),
  }),
]);

Deno.serve(async (req: Request) => {
  const corsPre = handleCors(req);
  if (corsPre) return corsPre;

  const corsHeaders = getCorsHeaders(req);

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Chỉ hỗ trợ phương thức POST.');
    }

    const auth = await requireAuth(req);

    if (auth.profile.role !== 'admin') {
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền Quản trị viên.');
    }

    if (!auth.isAal2) {
      throw new AppError(
        403,
        'MFA_REQUIRED',
        'Tài khoản Quản trị viên bắt buộc xác thực MFA (AAL2) trước khi thực hiện thao tác quản trị.'
      );
    }

    await enforceRateLimit(auth.supabaseAdminClient, auth.user.id, 'admin-actions', 60, 60);

    const rawBody = await req.json().catch(() => {
      throw new AppError(400, 'INVALID_JSON', 'Nội dung JSON không hợp lệ.');
    });
    const input = AdminActionSchema.parse(rawBody);

    switch (input.action) {
      case 'update_user_role': {
        if (input.targetUserId === auth.user.id && input.role !== 'admin') {
          throw new AppError(400, 'SELF_DEMOTION_BLOCKED', 'Không thể tự hạ vai trò Quản trị viên của chính mình.');
        }

        const { data: before } = await auth.supabaseAdminClient
          .from('profiles')
          .select('id, email, role, is_suspended, mfa_enforced')
          .eq('id', input.targetUserId)
          .single();

        if (!before) {
          throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản mục tiêu.');
        }

        const { data: updated, error: updateErr } = await auth.supabaseAdminClient
          .from('profiles')
          .update({ role: input.role })
          .eq('id', input.targetUserId)
          .select('id, email, full_name, role, is_suspended, mfa_enforced')
          .single();

        if (updateErr || !updated) {
          throw new AppError(500, 'UPDATE_FAILED', 'Không thể cập nhật vai trò người dùng.');
        }

        await auth.supabaseAdminClient.rpc('log_audit_event', {
          p_actor_id: auth.user.id,
          p_actor_role: 'admin',
          p_action: 'admin_update_user_role',
          p_entity_type: 'profiles',
          p_entity_id: input.targetUserId,
          p_metadata: { fromRole: before.role, toRole: input.role },
          p_target_table: 'profiles',
          p_before_state: before,
          p_after_state: updated,
        });

        return jsonResponse({ profile: updated }, 200, corsHeaders);
      }

      case 'toggle_user_suspension': {
        if (input.targetUserId === auth.user.id && input.isSuspended) {
          throw new AppError(400, 'SELF_SUSPENSION_BLOCKED', 'Không thể tự tạm khóa tài khoản của chính mình.');
        }

        const { data: before } = await auth.supabaseAdminClient
          .from('profiles')
          .select('id, email, role, is_suspended, mfa_enforced')
          .eq('id', input.targetUserId)
          .single();

        if (!before) {
          throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản mục tiêu.');
        }

        const { data: updated, error: updateErr } = await auth.supabaseAdminClient
          .from('profiles')
          .update({ is_suspended: input.isSuspended })
          .eq('id', input.targetUserId)
          .select('id, email, full_name, role, is_suspended, mfa_enforced')
          .single();

        if (updateErr || !updated) {
          throw new AppError(500, 'UPDATE_FAILED', 'Không thể cập nhật trạng thái tạm khóa.');
        }

        await auth.supabaseAdminClient.rpc('log_audit_event', {
          p_actor_id: auth.user.id,
          p_actor_role: 'admin',
          p_action: input.isSuspended ? 'admin_suspend_user' : 'admin_unsuspend_user',
          p_entity_type: 'profiles',
          p_entity_id: input.targetUserId,
          p_metadata: { isSuspended: input.isSuspended },
          p_target_table: 'profiles',
          p_before_state: before,
          p_after_state: updated,
        });

        return jsonResponse({ profile: updated }, 200, corsHeaders);
      }

      case 'enforce_user_mfa': {
        const { data: before } = await auth.supabaseAdminClient
          .from('profiles')
          .select('id, email, role, is_suspended, mfa_enforced')
          .eq('id', input.targetUserId)
          .single();

        if (!before) {
          throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản mục tiêu.');
        }

        const { data: updated, error: updateErr } = await auth.supabaseAdminClient
          .from('profiles')
          .update({ mfa_enforced: input.mfaEnforced })
          .eq('id', input.targetUserId)
          .select('id, email, full_name, role, is_suspended, mfa_enforced')
          .single();

        if (updateErr || !updated) {
          throw new AppError(500, 'UPDATE_FAILED', 'Không thể cập nhật chính sách MFA.');
        }

        await auth.supabaseAdminClient.rpc('log_audit_event', {
          p_actor_id: auth.user.id,
          p_actor_role: 'admin',
          p_action: 'admin_enforce_user_mfa',
          p_entity_type: 'profiles',
          p_entity_id: input.targetUserId,
          p_metadata: { mfaEnforced: input.mfaEnforced },
          p_target_table: 'profiles',
          p_before_state: before,
          p_after_state: updated,
        });

        return jsonResponse({ profile: updated }, 200, corsHeaders);
      }

      case 'approve_ai_questions': {
        const { data: updated, error: updateErr } = await auth.supabaseAdminClient
          .from('questions')
          .update({ status: 'approved', approved_by: auth.user.id })
          .in('id', input.questionIds)
          .select('id, status');

        if (updateErr) {
          throw new AppError(500, 'APPROVE_FAILED', 'Không thể duyệt các câu hỏi đã chọn.');
        }

        await auth.supabaseAdminClient.rpc('log_audit_event', {
          p_actor_id: auth.user.id,
          p_actor_role: 'admin',
          p_action: 'admin_approve_ai_questions',
          p_entity_type: 'questions',
          p_entity_id: input.questionIds.join(','),
          p_metadata: { count: updated?.length ?? 0, questionIds: input.questionIds },
          p_target_table: 'questions',
          p_before_state: null,
          p_after_state: { status: 'approved', count: updated?.length ?? 0 },
        });

        return jsonResponse(
          { approvedCount: updated?.length ?? 0, questionIds: (updated ?? []).map((r) => r.id) },
          200,
          corsHeaders
        );
      }

      case 'archive_questions': {
        const { data: updated, error: updateErr } = await auth.supabaseAdminClient
          .from('questions')
          .update({ status: 'archived' })
          .in('id', input.questionIds)
          .select('id, status');

        if (updateErr) {
          throw new AppError(500, 'ARCHIVE_FAILED', 'Không thể lưu trữ các câu hỏi đã chọn.');
        }

        await auth.supabaseAdminClient.rpc('log_audit_event', {
          p_actor_id: auth.user.id,
          p_actor_role: 'admin',
          p_action: 'admin_archive_questions',
          p_entity_type: 'questions',
          p_entity_id: input.questionIds.join(','),
          p_metadata: { count: updated?.length ?? 0, questionIds: input.questionIds },
          p_target_table: 'questions',
          p_before_state: null,
          p_after_state: { status: 'archived', count: updated?.length ?? 0 },
        });

        return jsonResponse(
          { archivedCount: updated?.length ?? 0, questionIds: (updated ?? []).map((r) => r.id) },
          200,
          corsHeaders
        );
      }

      case 'audit_summary': {
        const [
          { data: auditLogs },
          { data: securityEvents },
          { data: adminActivityLogs },
          { count: pendingAiCount },
          { count: suspendedUsersCount },
          { count: openReportsCount },
        ] = await Promise.all([
          auth.supabaseAdminClient
            .from('audit_logs')
            .select('id, actor_id, actor_role, action, entity_type, entity_id, metadata, created_at')
            .order('created_at', { ascending: false })
            .limit(input.limit),
          auth.supabaseAdminClient
            .from('security_events')
            .select('id, user_id, event_type, severity, details, created_at')
            .order('created_at', { ascending: false })
            .limit(input.limit),
          auth.supabaseAdminClient
            .from('admin_activity_logs')
            .select('id, admin_id, action, target_table, target_id, created_at')
            .order('created_at', { ascending: false })
            .limit(input.limit),
          auth.supabaseAdminClient
            .from('questions')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'pending_ai'),
          auth.supabaseAdminClient
            .from('profiles')
            .select('id', { count: 'exact', head: true })
            .eq('is_suspended', true),
          auth.supabaseAdminClient
            .from('question_error_reports')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'open'),
        ]);

        await auth.supabaseAdminClient.rpc('log_audit_event', {
          p_actor_id: auth.user.id,
          p_actor_role: 'admin',
          p_action: 'admin_view_audit_summary',
          p_entity_type: 'security_overview',
          p_entity_id: null,
          p_metadata: { limit: input.limit },
        });

        return jsonResponse(
          {
            metrics: {
              pendingAiQuestions: pendingAiCount ?? 0,
              suspendedUsers: suspendedUsersCount ?? 0,
              openErrorReports: openReportsCount ?? 0,
            },
            auditLogs: auditLogs ?? [],
            securityEvents: securityEvents ?? [],
            adminActivityLogs: adminActivityLogs ?? [],
          },
          200,
          corsHeaders
        );
      }
    }
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
