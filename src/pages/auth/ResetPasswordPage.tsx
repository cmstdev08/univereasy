import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, KeyRound, Lock } from 'lucide-react';
import { Button, Card, Input } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';

const resetSchema = z
  .object({
    password: z.string().min(8, 'Mật khẩu mới tối thiểu 8 ký tự.'),
    confirmPassword: z.string().min(8, 'Vui lòng xác nhận mật khẩu.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp.',
    path: ['confirmPassword'],
  });

type ResetValues = z.infer<typeof resetSchema>;

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const { updatePassword, session } = useAuth();
  const { showToast } = useToast();

  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = async (values: ResetValues) => {
    setErrorMsg(null);
    try {
      await updatePassword(values.password);
      setDone(true);
      showToast({ title: 'Đã cập nhật mật khẩu mới', variant: 'success' });
      setTimeout(() => navigate('/dashboard', { replace: true }), 1200);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật mật khẩu. Liên kết khôi phục có thể đã hết hạn.'
      );
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)] px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-primary)] text-lg font-bold text-white">
            ES
          </div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Đặt lại mật khẩu</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Thiết lập mật khẩu mới bảo mật cho tài khoản ECON STUDY
          </p>
        </div>

        <Card padding="lg" className="space-y-4">
          {done ? (
            <div className="space-y-3 py-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary-light)] text-[var(--color-primary)]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Cập nhật mật khẩu thành công! Đang chuyển hướng...
              </p>
            </div>
          ) : (
            <>
              {!session && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  Hãy mở trang này từ liên kết khôi phục mật khẩu được gửi qua email của bạn.
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[var(--color-danger)] dark:border-red-900 dark:bg-red-950/40"
                >
                  {errorMsg}
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4">
                <Input
                  label="Mật khẩu mới"
                  type="password"
                  leftIcon={<Lock className="h-4 w-4" />}
                  placeholder="Tối thiểu 8 ký tự"
                  error={errors.password?.message}
                  {...register('password')}
                />
                <Input
                  label="Xác nhận mật khẩu mới"
                  type="password"
                  leftIcon={<Lock className="h-4 w-4" />}
                  placeholder="Nhập lại mật khẩu mới"
                  error={errors.confirmPassword?.message}
                  {...register('confirmPassword')}
                />
                <Button
                  type="submit"
                  fullWidth
                  loading={isSubmitting}
                  leftIcon={<KeyRound className="h-4 w-4" />}
                >
                  Cập nhật mật khẩu
                </Button>
              </form>

              <p className="text-center text-xs text-[var(--text-secondary)]">
                <Link to="/login" className="text-[var(--color-primary)] hover:underline">
                  Quay lại đăng nhập
                </Link>
              </p>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
