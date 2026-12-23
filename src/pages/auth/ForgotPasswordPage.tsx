import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CheckCircle2, Mail, Send } from 'lucide-react';
import { Button, Card, Input } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';

const forgotSchema = z.object({
  email: z.string().trim().email('Vui lòng nhập email hợp lệ.'),
});

type ForgotValues = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotValues) => {
    setErrorMsg(null);
    try {
      await resetPassword(values.email);
      setSent(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể gửi email đặt lại mật khẩu.'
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
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Quên mật khẩu</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Nhập email tài khoản của bạn để nhận liên kết khôi phục mật khẩu
          </p>
        </div>

        <Card padding="lg" className="space-y-4">
          {sent ? (
            <div className="space-y-4 py-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary-light)] text-[var(--color-primary)]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Đã gửi liên kết đặt lại mật khẩu
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Vui lòng kiểm tra hộp thư đến (và thư mục Spam) để mở liên kết khôi phục mật khẩu.
              </p>
              <Link to="/login" className="inline-block">
                <Button variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                  Quay lại đăng nhập
                </Button>
              </Link>
            </div>
          ) : (
            <>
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
                  label="Email đã đăng ký"
                  type="email"
                  leftIcon={<Mail className="h-4 w-4" />}
                  placeholder="sinhvien@ueh.edu.vn"
                  error={errors.email?.message}
                  {...register('email')}
                />
                <Button
                  type="submit"
                  fullWidth
                  loading={isSubmitting}
                  leftIcon={<Send className="h-4 w-4" />}
                >
                  Gửi liên kết đặt lại mật khẩu
                </Button>
              </form>

              <div className="text-center">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Quay lại đăng nhập
                </Link>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
