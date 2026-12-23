import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  adminApproveAiQuestions,
  adminArchiveQuestions,
  adminEnforceUserMfa,
  adminToggleUserSuspension,
  adminUpdateUserRole,
  fetchAdminAuditSummary,
  listAdminActivityLogs,
  listAllProfilesForAdmin,
  listAuditLogs,
  listSecurityEvents,
} from '@/services/adminService';
import type { UserRole } from '@/types/domain';
import { questionKeys } from './useQuestions';

export const adminKeys = {
  all: ['admin'] as const,
  profiles: (search?: string) => ['admin', 'profiles', search ?? ''] as const,
  auditSummary: (limit: number) => ['admin', 'audit-summary', limit] as const,
  auditLogs: (limit: number) => ['admin', 'audit-logs', limit] as const,
  securityEvents: (limit: number) => ['admin', 'security-events', limit] as const,
  activityLogs: (limit: number) => ['admin', 'activity-logs', limit] as const,
};

export function useAdminProfiles(search?: string, enabled = true) {
  return useQuery({
    queryKey: adminKeys.profiles(search),
    queryFn: () => listAllProfilesForAdmin(search),
    enabled,
  });
}

export function useAdminAuditSummary(limit = 25, enabled = true) {
  return useQuery({
    queryKey: adminKeys.auditSummary(limit),
    queryFn: () => fetchAdminAuditSummary(limit),
    enabled,
    retry: false,
  });
}

export function useAuditLogs(limit = 50, enabled = true) {
  return useQuery({
    queryKey: adminKeys.auditLogs(limit),
    queryFn: () => listAuditLogs(limit),
    enabled,
  });
}

export function useSecurityEvents(limit = 50, enabled = true) {
  return useQuery({
    queryKey: adminKeys.securityEvents(limit),
    queryFn: () => listSecurityEvents(limit),
    enabled,
  });
}

export function useAdminActivityLogs(limit = 50, enabled = true) {
  return useQuery({
    queryKey: adminKeys.activityLogs(limit),
    queryFn: () => listAdminActivityLogs(limit),
    enabled,
  });
}

export function useAdminMutations() {
  const qc = useQueryClient();

  const invalidateAdmin = () => {
    void qc.invalidateQueries({ queryKey: adminKeys.all });
  };

  const updateUserRole = useMutation({
    mutationFn: (params: { targetUserId: string; role: UserRole }) =>
      adminUpdateUserRole(params.targetUserId, params.role),
    onSuccess: invalidateAdmin,
  });

  const toggleUserSuspension = useMutation({
    mutationFn: (params: { targetUserId: string; isSuspended: boolean }) =>
      adminToggleUserSuspension(params.targetUserId, params.isSuspended),
    onSuccess: invalidateAdmin,
  });

  const enforceUserMfa = useMutation({
    mutationFn: (params: { targetUserId: string; mfaEnforced: boolean }) =>
      adminEnforceUserMfa(params.targetUserId, params.mfaEnforced),
    onSuccess: invalidateAdmin,
  });

  const approveAiQuestions = useMutation({
    mutationFn: (questionIds: string[]) => adminApproveAiQuestions(questionIds),
    onSuccess: () => {
      invalidateAdmin();
      void qc.invalidateQueries({ queryKey: questionKeys.all });
    },
  });

  const archiveQuestions = useMutation({
    mutationFn: (questionIds: string[]) => adminArchiveQuestions(questionIds),
    onSuccess: () => {
      invalidateAdmin();
      void qc.invalidateQueries({ queryKey: questionKeys.all });
    },
  });

  return {
    updateUserRole,
    toggleUserSuspension,
    enforceUserMfa,
    approveAiQuestions,
    archiveQuestions,
  };
}
