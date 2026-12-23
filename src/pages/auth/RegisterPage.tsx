import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, CheckCircle2, GraduationCap, Lock, Mail, User, UserPlus } from 'lucide-react';
import { Button, Card, Input } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';

const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Vui lòng nhập họ và tên (tối thiểu 2 ký tự).'),
    email: z.string().trim().email('Email không đúng định dạng.'),
    university: z.string().trim().optional(),
    major: z.string().trim().optional(),
    password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự.'),
    confirmPassword: z.string().min(8, 'Vui lòng nhập lại mật khẩu.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp.',
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const { signUp } = useAuth();
  const { showToast } = useToast();

  const [formError, setFormError] = useState<string | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      full_name: '',
      email: '',
      university: '',
      major: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setFormError(null);
    try {
      const res = await signUp({
        email: values.email,
        password: values.password,
        fullName: values.full_name,
        university: values.university,
        major: values.major,
      });

      if (res.needsEmailConfirmation) {
        setNeedsConfirmation(true);
        showToast({
          title: 'Đăng ký thành công!',
          description: 'Vui lòng kiểm tra hộp thư email để xác thực tài khoản.',
          variant: 'success',
        });
      } else {
        showToast({ title: 'Chào mừng bạn đến với ECON STUDY!', variant: 'success' });
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Không thể tạo tài khoản. Vui lòng thử lại.'
      );
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)] px-4 py-10">
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-primary)] text-lg font-bold text-white">
            ES
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Tạo tài khoản sinh viên
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Bắt đầu hành trình chinh phục các học phần Kinh tế &amp; Quản trị
          </p>
        </div>

        <Card padding="lg" className="space-y-5">
          {needsConfirmation ? (
            <div className="space-y-4 py-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary-light)] text-[var(--color-primary)]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                Kiểm tra email để kích hoạt tài khoản
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Chúng tôi đã gửi liên kết xác nhận đến email của bạn. Sau khi xác nhận, bạn có thể đăng nhập vào ECON STUDY.
              </p>
              <Link to="/login" className="inline-block">
                <Button>Quay lại trang đăng nhập</Button>
              </Link>
            </div>
          ) : (
            <>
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
                  label="Họ và tên"
                  leftIcon={<User className="h-4 w-4" />}
                  placeholder="Nguyễn Văn A"
                  error={errors.full_name?.message}
                  {...register('full_name')}
                />

                <Input
                  label="Email"
                  type="email"
                  autoComplete="email"
                  leftIcon={<Mail className="h-4 w-4" />}
                  placeholder="sinhvien@ueh.edu.vn"
                  error={errors.email?.message}
                  {...register('email')}
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Trường đại học (tùy chọn)"
                    leftIcon={<Building2 className="h-4 w-4" />}
                    placeholder="VD: ĐH Kinh tế TP.HCM"
                    error={errors.university?.message}
                    {...register('university')}
                  />
                  <Input
                    label="Chuyên ngành (tùy chọn)"
                    leftIcon={<GraduationCap className="h-4 w-4" />}
                    placeholder="VD: Quản trị kinh doanh"
                    error={errors.major?.message}
                    {...register('major')}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Mật khẩu"
                    type="password"
                    autoComplete="new-password"
                    leftIcon={<Lock className="h-4 w-4" />}
                    placeholder="Tối thiểu 8 ký tự"
                    error={errors.password?.message}
                    {...register('password')}
                  />
                  <Input
                    label="Xác nhận mật khẩu"
                    type="password"
                    autoComplete="new-password"
                    leftIcon={<Lock className="h-4 w-4" />}
                    placeholder="Nhập lại mật khẩu"
                    error={errors.confirmPassword?.message}
                    {...register('confirmPassword')}
                  />
                </div>

                <Button
                  type="submit"
                  fullWidth
                  size="lg"
                  loading={isSubmitting}
                  leftIcon={<UserPlus className="h-4 w-4" />}
                >
                  Đăng ký tài khoản
                </Button>
              </form>

              <p className="text-center text-sm text-[var(--text-secondary)]">
                Đã có tài khoản?{' '}
                <Link
                  to="/login"
                  className="font-semibold text-[var(--color-primary)] hover:underline"
                >
                  Đăng nhập
                </Link>
              </p>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
