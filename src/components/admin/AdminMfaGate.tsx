import { useMemo, useState } from 'react';
import { KeyRound, ShieldCheck, Smartphone } from 'lucide-react';
import { Badge, Button, Card, Input } from '@/components/ui';
import { useAuth, type MfaEnrollmentResult } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';

export interface AdminMfaGateProps {
  badgeText?: string;
  description?: string;
}

export function AdminMfaGate({
  badgeText = 'Bắt buộc cho Admin',
  description,
}: AdminMfaGateProps = {}) {
  const { profile, mfaFactors, enrollMfa, verifyMfa, refreshAal } = useAuth();
  const { showToast } = useToast();

  const verifiedFactor = useMemo(
    () => mfaFactors.find((f) => f.status === 'verified') ?? null,
    [mfaFactors]
  );

  const [enrollment, setEnrollment] = useState<MfaEnrollmentResult | null>(null);
  const [code, setCode] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const handleStartEnroll = async () => {
    setEnrolling(true);
    try {
      const res = await enrollMfa('ECON STUDY Admin TOTP');
      setEnrollment(res);
    } catch (err) {
      showToast({
        title: 'Không thể khởi tạo mã QR MFA',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    } finally {
      setEnrolling(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const factorId = verifiedFactor?.id ?? enrollment?.factorId;
    if (!factorId) {
      showToast({
        title: 'Chưa có thiết bị xác thực TOTP',
        description: 'Vui lòng tạo mã QR TOTP trước khi xác minh.',
        variant: 'warning',
      });
      return;
    }

    const cleanCode = code.replace(/\s+/g, '');
    if (cleanCode.length !== 6) {
      showToast({
        title: 'Mã OTP gồm 6 chữ số',
        description: 'Vui lòng nhập đầy đủ 6 chữ số từ ứng dụng Authenticator.',
        variant: 'warning',
      });
      return;
    }

    setVerifying(true);
    try {
      await verifyMfa(factorId, cleanCode);
      const nextAal = await refreshAal();
      if (nextAal === 'aal2') {
        showToast({
          title: 'Xác thực MFA thành công',
          description: 'Phiên quản trị đã được nâng lên mức bảo mật AAL2.',
          variant: 'success',
        });
      }
    } catch (err) {
      showToast({
        title: 'Mã xác thực không hợp lệ',
        description: err instanceof Error ? err.message : 'Vui lòng kiểm tra mã TOTP.',
        variant: 'error',
      });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg py-10">
      <Card padding="lg" className="space-y-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-[var(--text-primary)]">
                Xác thực 2 bước (MFA / AAL2)
              </h1>
              <Badge variant="warning">{badgeText}</Badge>
            </div>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {description ??
                `Xin chào ${profile?.full_name || 'Quản trị viên'}. Để bảo vệ dữ liệu hệ thống và kỳ thi, bạn cần nâng cấp phiên đăng nhập từ AAL1 lên AAL2 bằng TOTP Authenticator.`}
            </p>
          </div>
        </div>

        {!verifiedFactor && !enrollment && (
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/40 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
              <Smartphone className="h-4 w-4 text-[var(--color-primary)]" />
              <span>Tài khoản chưa kích hoạt TOTP Authenticator</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Nhấn nút bên dưới để tạo mã QR và quét bằng Google Authenticator, Microsoft Authenticator hoặc Authy.
            </p>
            <Button onClick={() => void handleStartEnroll()} loading={enrolling}>
              Thiết lập TOTP QR ngay
            </Button>
          </div>
        )}

        {enrollment && !verifiedFactor && (
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/30 p-4 space-y-3 text-center">
            <p className="text-xs font-medium text-[var(--text-primary)]">
              Quét mã QR bằng ứng dụng Authenticator của bạn
            </p>
            <div className="mx-auto inline-block rounded-xl bg-white p-3">
              <img
                src={enrollment.qrCode}
                alt="Mã QR thiết lập TOTP"
                className="h-44 w-44 object-contain"
              />
            </div>
            <div className="rounded-lg bg-[var(--bg-surface)] px-3 py-2 text-xs">
              <span className="text-[var(--text-secondary)]">Mã bí mật (Secret): </span>
              <code className="font-mono font-semibold text-[var(--text-primary)]">
                {enrollment.secret}
              </code>
            </div>
          </div>
        )}

        {(verifiedFactor || enrollment) && (
          <form onSubmit={(e) => void handleVerify(e)} className="space-y-4">
            <Input
              label="Nhập mã xác thực 6 chữ số (TOTP)"
              leftIcon={<KeyRound className="h-4 w-4" />}
              placeholder="Ví dụ: 123456"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
            <Button type="submit" fullWidth loading={verifying}>
              Xác minh & Mở khóa Quản trị (AAL2)
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
