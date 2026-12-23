import type { ReactNode } from 'react';
import { Link, Navigate, Outlet } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import { AdminMfaGate } from '@/components/admin';
import { Button, Card, LoadingSpinner } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';

export interface AdminRouteProps {
  children?: ReactNode;
}

export function AdminRoute({ children }: AdminRouteProps) {
  const { user, profile, aal, loading } = useAuth();

  if (loading) {
    return <LoadingSpinner fullPage label="Đang kiểm tra quyền quản trị..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (profile?.role !== 'admin') {
    return (
      <div className="mx-auto max-w-md py-12">
        <Card padding="lg" className="text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-[var(--color-danger)] dark:bg-red-950/50">
            <ShieldOff className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">
            Không có quyền truy cập khu vực Quản trị
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Trang này chỉ dành cho tài khoản có vai trò Quản trị viên (Admin).
          </p>
          <Link to="/dashboard">
            <Button variant="primary">Quay lại Tổng quan</Button>
          </Link>
        </Card>
      </div>
    );
  }

  if (aal !== 'aal2') {
    return <AdminMfaGate />;
  }

  return children ? <>{children}</> : <Outlet />;
}
