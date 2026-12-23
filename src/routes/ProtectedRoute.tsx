import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LogOut, ShieldAlert } from 'lucide-react';
import { AdminMfaGate } from '@/components/admin';
import { Button, Card, LoadingSpinner } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';

export interface ProtectedRouteProps {
  children?: ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, profile, aal, loading, signOut } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner fullPage label="Đang tải phiên làm việc..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (profile?.is_suspended) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)] p-4">
        <Card padding="lg" className="max-w-md text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-[var(--color-danger)] dark:bg-red-950/50">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">
            Tài khoản đang bị tạm khóa
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Tài khoản {profile.email} hiện đã bị quản trị viên tạm khóa quyền truy cập. Vui lòng liên hệ bộ phận hỗ trợ nếu có nhầm lẫn.
          </p>
          <Button
            variant="outline"
            leftIcon={<LogOut className="h-4 w-4" />}
            onClick={() => void signOut()}
          >
            Đăng xuất
          </Button>
        </Card>
      </div>
    );
  }

  if (profile?.mfa_enforced && aal !== 'aal2') {
    return (
      <div className="min-h-screen bg-[var(--bg-app)] p-4">
        <AdminMfaGate
          badgeText="Bắt buộc MFA"
          description={`Xin chào ${profile.full_name || profile.email}. Tài khoản của bạn đang bật chính sách bắt buộc xác thực 2 bước (mfa_enforced), vui lòng xác minh mã TOTP (AAL2) để tiếp tục truy cập.`}
        />
      </div>
    );
  }

  return children ? <>{children}</> : <Outlet />;
}
