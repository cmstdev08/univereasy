import { useState } from 'react';
import { Lock, Search, ShieldAlert, Unlock, Users } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Select,
  TableSkeleton,
} from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useAdminMutations, useAdminProfiles } from '@/hooks/useAdmin';
import { useDebounce } from '@/hooks/useDebounce';
import { formatDateVi } from '@/utils/formatters';
import type { UserRole } from '@/types/domain';

export function UserAdminPanel() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const { data: profiles = [], isLoading, isError, refetch } = useAdminProfiles(debouncedSearch);
  const adminMut = useAdminMutations();

  const handleRoleChange = async (targetUserId: string, role: UserRole) => {
    try {
      await adminMut.updateUserRole.mutateAsync({ targetUserId, role });
      showToast({ title: 'Đã cập nhật vai trò người dùng', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Không thể đổi vai trò',
        description: err instanceof Error ? err.message : 'Vui lòng kiểm tra quyền AAL2.',
        variant: 'error',
      });
    }
  };

  const handleToggleSuspend = async (targetUserId: string, nextSuspended: boolean) => {
    try {
      await adminMut.toggleUserSuspension.mutateAsync({
        targetUserId,
        isSuspended: nextSuspended,
      });
      showToast({
        title: nextSuspended ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Thao tác thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleToggleMfa = async (targetUserId: string, nextEnforced: boolean) => {
    try {
      await adminMut.enforceUserMfa.mutateAsync({
        targetUserId,
        mfaEnforced: nextEnforced,
      });
      showToast({
        title: nextEnforced ? 'Đã bật bắt buộc MFA' : 'Đã tắt bắt buộc MFA',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Thao tác thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-[var(--color-primary)]" />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Quản lý người dùng ({profiles.length})
          </h2>
        </div>
        <div className="w-full sm:w-80">
          <Input
            placeholder="Tìm theo tên, email, mã SV..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </Card>

      {isLoading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : profiles.length === 0 ? (
        <EmptyState title="Không tìm thấy người dùng" />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-default)] bg-[var(--bg-muted)]/60 text-xs uppercase text-[var(--text-secondary)]">
                <tr>
                  <th className="p-3">Họ tên & Email</th>
                  <th className="p-3">Vai trò</th>
                  <th className="p-3">Trạng thái</th>
                  <th className="p-3">MFA</th>
                  <th className="p-3">Ngày tạo</th>
                  <th className="p-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {profiles.map((p) => {
                  const isSelf = p.id === currentUser?.id;
                  return (
                    <tr key={p.id} className="hover:bg-[var(--bg-muted)]/30">
                      <td className="p-3">
                        <p className="font-medium text-[var(--text-primary)]">
                          {p.full_name} {isSelf && <Badge variant="primary">Bạn</Badge>}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">{p.email}</p>
                      </td>
                      <td className="p-3 w-40">
                        <Select
                          value={p.role}
                          disabled={isSelf || adminMut.updateUserRole.isPending}
                          onChange={(e) => void handleRoleChange(p.id, e.target.value as UserRole)}
                          options={[
                            { value: 'student', label: 'Student' },
                            { value: 'teacher', label: 'Teacher / Editor' },
                            { value: 'admin', label: 'Admin' },
                          ]}
                        />
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <Badge variant={p.is_suspended ? 'danger' : 'success'}>
                          {p.is_suspended ? 'Đã khóa' : 'Hoạt động'}
                        </Badge>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <Badge variant={p.mfa_enforced ? 'primary' : 'neutral'}>
                          {p.mfa_enforced ? 'Bắt buộc MFA' : 'Tùy chọn'}
                        </Badge>
                      </td>
                      <td className="p-3 whitespace-nowrap text-xs text-[var(--text-secondary)]">
                        {formatDateVi(p.created_at)}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={adminMut.enforceUserMfa.isPending}
                            leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
                            onClick={() => void handleToggleMfa(p.id, !p.mfa_enforced)}
                          >
                            {p.mfa_enforced ? 'Gỡ MFA' : 'Ép MFA'}
                          </Button>
                          <Button
                            size="sm"
                            variant={p.is_suspended ? 'secondary' : 'danger'}
                            disabled={isSelf || adminMut.toggleUserSuspension.isPending}
                            leftIcon={
                              p.is_suspended ? (
                                <Unlock className="h-3.5 w-3.5" />
                              ) : (
                                <Lock className="h-3.5 w-3.5" />
                              )
                            }
                            onClick={() => void handleToggleSuspend(p.id, !p.is_suspended)}
                          >
                            {p.is_suspended ? 'Mở khóa' : 'Khóa'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
