import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Lock, LogIn, Mail } from 'lucide-react';
import { Button, Card, Input } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';

const loginSchema = z.object({
  email: z.string().trim().email('Email không đúng định dạng.'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn, isConfigured } = useAuth();
  const { showToast } = useToast();

  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ||
    '/dashboard';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setFormError(null);
    try {
      await signIn(values.email, values.password);
      showToast({ title: 'Đăng nhập thành công', variant: 'success' });
      navigate(fromPath, { replace: true });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Không thể đăng nhập. Vui lòng kiểm tra lại email và mật khẩu.';
      setFormError(message);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)] px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        {/* Brand */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-primary)] text-lg font-bold text-white">
            ES
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Đăng nhập ECON STUDY
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Nền tảng học tập &amp; ôn thi dành cho sinh viên khối ngành Kinh tế
          </p>
        </div>

        <Card padding="lg" className="space-y-5">
          {!isConfigured && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              Chưa cấu hình biến môi trường Supabase (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[var(--color-danger)] dark:border-red-900 dark:bg-red-950/40"
            >
              {formError}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4">
            <Input
              label="Email sinh viên"
              type="email"
              autoComplete="email"
              leftIcon={<Mail className="h-4 w-4" />}
              placeholder="name@university.edu.vn"
              error={errors.email?.message}
              {...register('email')}
            />

            <Input
              label="Mật khẩu"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              leftIcon={<Lock className="h-4 w-4" />}
              placeholder="••••••••"
              error={errors.password?.message}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
              {...register('password')}
            />

            <div className="flex items-center justify-end">
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[var(--color-primary)] hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>

            <Button
              type="submit"
              fullWidth
              size="lg"
              loading={isSubmitting}
              leftIcon={<LogIn className="h-4 w-4" />}
            >
              Đăng nhập
            </Button>
          </form>

          <p className="text-center text-sm text-[var(--text-secondary)]">
            Chưa có tài khoản?{' '}
            <Link
              to="/register"
              className="font-semibold text-[var(--color-primary)] hover:underline"
            >
              Đăng ký ngay
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
