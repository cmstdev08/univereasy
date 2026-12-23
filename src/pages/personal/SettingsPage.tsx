import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  KeyRound,
  Palette,
  QrCode,
  Shield,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Input,
  Select,
  Skeleton,
  Tabs,
} from '@/components/ui';
import { useAuth, type MfaEnrollmentResult } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { useSignedUrl, useUserSettings, useWorkspaceMutations } from '@/hooks';
import type { ThemeMode } from '@/types/domain';

function toQrImageSrc(rawQr: string): string {
  const trimmed = rawQr.trim();
  if (trimmed.startsWith('data:image')) return trimmed;
  return `data:image/svg+xml;utf8,${encodeURIComponent(trimmed)}`;
}

export function SettingsPage() {
  const [searchParams] = useSearchParams();
  const {
    profile,
    user,
    aal,
    mfaFactors,
    updatePassword,
    enrollMfa,
    verifyMfa,
    unenrollMfa,
  } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const { data: settings, isLoading: settingsLoading } = useUserSettings();
  const { data: avatarUrl } = useSignedUrl('avatars', profile?.avatar_path);
  const wsMut = useWorkspaceMutations();

  const initialTab = searchParams.get('tab') === 'security' ? 'security' : 'profile';
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    const qTab = searchParams.get('tab');
    if (qTab && ['profile', 'preferences', 'password', 'security'].includes(qTab)) {
      setActiveTab(qTab);
    }
  }, [searchParams]);

  // Profile form
  const [fullName, setFullName] = useState('');
  const [university, setUniversity] = useState('');
  const [major, setMajor] = useState('');
  const [studentCode, setStudentCode] = useState('');

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? '');
      setUniversity(profile.university ?? '');
      setMajor(profile.major ?? '');
      setStudentCode(profile.student_code ?? '');
    }
  }, [profile]);

  // Preferences form
  const [dailyTarget, setDailyTarget] = useState('60');
  const [weeklyTarget, setWeeklyTarget] = useState('420');
  const [pomodoroFocus, setPomodoroFocus] = useState('25');
  const [pomodoroBreak, setPomodoroBreak] = useState('5');
  const [notifEnabled, setNotifEnabled] = useState(true);

  useEffect(() => {
    if (settings) {
      setDailyTarget(String(settings.daily_study_target_minutes));
      setWeeklyTarget(String(settings.weekly_study_target_minutes));
      setPomodoroFocus(String(settings.pomodoro_focus_min));
      setPomodoroBreak(String(settings.pomodoro_break_min));
      setNotifEnabled(settings.notifications_enabled);
    }
  }, [settings]);

  // Password form
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);

  // MFA enrollment state
  const [enrollData, setEnrollData] = useState<MfaEnrollmentResult | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [challengeFactorId, setChallengeFactorId] = useState<string | null>(null);
  const [mfaLoading, setMfaLoading] = useState(false);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      showToast({ title: 'Vui lòng nhập họ và tên', variant: 'warning' });
      return;
    }
    try {
      await wsMut.updateProfile.mutateAsync({
        full_name: fullName.trim(),
        university: university.trim() || null,
        major: major.trim() || null,
        student_code: studentCode.trim() || null,
      });
      showToast({ title: 'Đã cập nhật hồ sơ cá nhân', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Không thể cập nhật hồ sơ',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleUploadAvatar = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await wsMut.uploadAvatar.mutateAsync(file);
      showToast({ title: 'Đã cập nhật ảnh đại diện', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Không thể tải ảnh đại diện',
        description: err instanceof Error ? err.message : 'Ảnh PNG/JPG/WebP tối đa 5 MB.',
        variant: 'error',
      });
    }
  };

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await wsMut.saveSettings.mutateAsync({
        theme,
        daily_study_target_minutes: Math.max(5, Math.min(720, Number(dailyTarget) || 60)),
        weekly_study_target_minutes: Math.max(30, Number(weeklyTarget) || 420),
        pomodoro_focus_min: Math.max(5, Math.min(180, Number(pomodoroFocus) || 25)),
        pomodoro_break_min: Math.max(1, Math.min(60, Number(pomodoroBreak) || 5)),
        notifications_enabled: notifEnabled,
      });
      showToast({ title: 'Đã lưu cài đặt học tập & Pomodoro', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Không thể lưu cài đặt',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast({ title: 'Mật khẩu mới tối thiểu 8 ký tự', variant: 'warning' });
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast({ title: 'Mật khẩu xác nhận không khớp', variant: 'warning' });
      return;
    }
    setPasswordLoading(true);
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      showToast({ title: 'Đã đổi mật khẩu thành công', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Không thể đổi mật khẩu',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleStartEnrollMfa = async () => {
    setMfaLoading(true);
    try {
      const res = await enrollMfa('ECON STUDY Authenticator');
      setEnrollData(res);
      setChallengeFactorId(res.factorId);
      setTotpCode('');
    } catch (err) {
      showToast({
        title: 'Không thể khởi tạo MFA TOTP',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    } finally {
      setMfaLoading(false);
    }
  };

  const handleVerifyMfa = async (e: FormEvent) => {
    e.preventDefault();
    const targetFactorId = challengeFactorId || enrollData?.factorId || mfaFactors[0]?.id;
    if (!targetFactorId || !totpCode.trim()) return;
    setMfaLoading(true);
    try {
      await verifyMfa(targetFactorId, totpCode);
      setEnrollData(null);
      setChallengeFactorId(null);
      setTotpCode('');
      showToast({
        title: 'Xác thực 2 bước (AAL2) thành công!',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Mã OTP không chính xác',
        description: err instanceof Error ? err.message : 'Vui lòng kiểm tra ứng dụng Authenticator.',
        variant: 'error',
      });
    } finally {
      setMfaLoading(false);
    }
  };

  const handleUnenrollMfa = async (factorId: string) => {
    setMfaLoading(true);
    try {
      await unenrollMfa(factorId);
      showToast({ title: 'Đã gỡ thiết bị xác thực TOTP', variant: 'info' });
    } catch (err) {
      showToast({
        title: 'Không thể gỡ yếu tố MFA',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    } finally {
      setMfaLoading(false);
    }
  };

  const tabItems = [
    { id: 'profile', label: 'Hồ sơ cá nhân', icon: <User className="h-3.5 w-3.5" /> },
    { id: 'preferences', label: 'Giao diện & Pomodoro', icon: <Palette className="h-3.5 w-3.5" /> },
    { id: 'password', label: 'Đổi mật khẩu', icon: <KeyRound className="h-3.5 w-3.5" /> },
    { id: 'security', label: 'Bảo mật MFA (TOTP)', icon: <Shield className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Hồ sơ &amp; Cài đặt tài khoản
        </h1>
        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
          Quản lý thông tin sinh viên, chế độ hiển thị Saltmoor, Pomodoro mặc định và xác thực 2 bước MFA.
        </p>
      </div>

      <Tabs items={tabItems} activeTab={activeTab} onChange={setActiveTab} />

      {/* 1. Profile */}
      {activeTab === 'profile' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-4 flex flex-col items-center text-center space-y-4">
            <div className="relative">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={profile?.full_name ?? 'Avatar'}
                  className="h-24 w-24 rounded-full object-cover border-2 border-[var(--color-primary)]"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[var(--color-primary-light)] text-2xl font-bold text-[var(--color-primary)]">
                  {(profile?.full_name || 'ES').slice(0, 2).toUpperCase()}
                </div>
              )}
              <label
                title="Đổi ảnh đại diện"
                className="absolute bottom-0 right-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[var(--color-primary)] text-white shadow hover:bg-[var(--color-primary-hover)]"
              >
                <Camera className="h-4 w-4" />
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={wsMut.uploadAvatar.isPending}
                  onChange={(e) => void handleUploadAvatar(e)}
                />
              </label>
            </div>
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                {profile?.full_name || 'Sinh viên'}
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                {profile?.email ?? user?.email}
              </p>
              <div className="mt-2 flex justify-center gap-1.5">
                <Badge variant="primary">
                  {profile?.role === 'admin'
                    ? 'Quản trị viên'
                    : profile?.role === 'teacher'
                      ? 'Giảng viên'
                      : 'Sinh viên'}
                </Badge>
                <Badge variant={aal === 'aal2' ? 'success' : 'neutral'}>
                  {aal === 'aal2' ? 'MFA AAL2' : 'AAL1'}
                </Badge>
              </div>
            </div>
          </Card>

          <Card className="lg:col-span-8">
            <CardHeader title="Thông tin học tập" subtitle="Cập nhật tên hiển thị và thông tin trường lớp" />
            <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Họ và tên"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
                <Input
                  label="Mã số sinh viên"
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="VD: 3122102xxxx"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Trường đại học"
                  value={university}
                  onChange={(e) => setUniversity(e.target.value)}
                  placeholder="VD: Đại học Kinh tế Quốc dân"
                />
                <Input
                  label="Chuyên ngành"
                  value={major}
                  onChange={(e) => setMajor(e.target.value)}
                  placeholder="VD: Tài chính doanh nghiệp"
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" loading={wsMut.updateProfile.isPending}>
                  Lưu thay đổi hồ sơ
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* 2. Preferences */}
      {activeTab === 'preferences' && (
        <Card className="max-w-2xl space-y-4">
          <CardHeader
            title="Giao diện &amp; Thời lượng Pomodoro mặc định"
            subtitle="Đồng bộ trực tiếp với cấu hình tài khoản của bạn trên Supabase"
          />
          {settingsLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : (
            <form onSubmit={(e) => void handleSavePreferences(e)} className="space-y-4">
              <Select
                label="Chế độ giao diện (Theme)"
                value={theme}
                onChange={(e) => setTheme(e.target.value as ThemeMode)}
                options={[
                  { value: 'light', label: 'Sáng (Saltmoor Light)' },
                  { value: 'dark', label: 'Tối (Saltmoor Dark)' },
                  { value: 'system', label: 'Theo hệ thống thiết bị' },
                ]}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Mục tiêu học mỗi ngày (phút)"
                  type="number"
                  min={5}
                  max={720}
                  value={dailyTarget}
                  onChange={(e) => setDailyTarget(e.target.value)}
                />
                <Input
                  label="Mục tiêu mỗi tuần (phút)"
                  type="number"
                  min={30}
                  value={weeklyTarget}
                  onChange={(e) => setWeeklyTarget(e.target.value)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Pomodoro tập trung (phút)"
                  type="number"
                  min={5}
                  max={180}
                  value={pomodoroFocus}
                  onChange={(e) => setPomodoroFocus(e.target.value)}
                />
                <Input
                  label="Pomodoro nghỉ ngắn (phút)"
                  type="number"
                  min={1}
                  max={60}
                  value={pomodoroBreak}
                  onChange={(e) => setPomodoroBreak(e.target.value)}
                />
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifEnabled}
                  onChange={(e) => setNotifEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[var(--color-primary)]"
                />
                <span>Nhận thông báo nhắc nhở lịch thi &amp; mục tiêu</span>
              </label>

              <div className="flex justify-end">
                <Button type="submit" loading={wsMut.saveSettings.isPending}>
                  Lưu cài đặt
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {/* 3. Password */}
      {activeTab === 'password' && (
        <Card className="max-w-lg space-y-4">
          <CardHeader
            title="Đổi mật khẩu đăng nhập"
            subtitle="Sử dụng mật khẩu mạnh tối thiểu 8 ký tự"
          />
          <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-4">
            <Input
              label="Mật khẩu mới"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              placeholder="Tối thiểu 8 ký tự"
            />
            <Input
              label="Xác nhận mật khẩu mới"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              placeholder="Nhập lại mật khẩu mới"
            />
            <div className="flex justify-end">
              <Button type="submit" loading={passwordLoading}>
                Cập nhật mật khẩu
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* 4. MFA Security */}
      {activeTab === 'security' && (
        <div className="max-w-2xl space-y-4">
          <Card className="space-y-4">
            <CardHeader
              title="Xác thực 2 bước TOTP (MFA)"
              subtitle="Bắt buộc đối với tài khoản Quản trị viên (Admin) và khuyến khích cho mọi tài khoản"
              action={
                <Badge variant={aal === 'aal2' ? 'success' : 'warning'} size="md">
                  {aal === 'aal2' ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" /> Đã xác minh AAL2
                    </>
                  ) : (
                    'Hiện tại: AAL1'
                  )}
                </Badge>
              }
            />

            {mfaFactors.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  Thiết bị xác thực đã liên kết
                </p>
                {mfaFactors.map((factor) => (
                  <div
                    key={factor.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] p-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-[var(--color-primary)]" />
                      <div>
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                          {factor.friendly_name || 'Ứng dụng TOTP Authenticator'}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Trạng thái: {factor.status === 'verified' ? 'Đã xác thực' : 'Chờ xác minh'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {aal !== 'aal2' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setChallengeFactorId(factor.id)}
                        >
                          Xác minh ngay
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={mfaLoading}
                        onClick={() => void handleUnenrollMfa(factor.id)}
                        leftIcon={<Trash2 className="h-3.5 w-3.5 text-[var(--color-danger)]" />}
                      >
                        Gỡ
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!enrollData && (
              <div className="flex items-center justify-between rounded-xl bg-[var(--bg-muted)]/60 p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    Thêm ứng dụng Authenticator (Google / Microsoft / Authy)
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Quét mã QR để tạo mã OTP 6 chữ số bảo vệ tài khoản của bạn.
                  </p>
                </div>
                <Button
                  size="sm"
                  loading={mfaLoading}
                  leftIcon={<QrCode className="h-4 w-4" />}
                  onClick={() => void handleStartEnrollMfa()}
                >
                  Thiết lập TOTP
                </Button>
              </div>
            )}

            {enrollData && (
              <div className="space-y-4 rounded-xl border border-[var(--color-primary)] bg-[var(--bg-muted)]/30 p-4">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Bước 1: Quét mã QR bằng ứng dụng Authenticator
                </p>
                <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                  <img
                    src={toQrImageSrc(enrollData.qrCode)}
                    alt="Mã QR TOTP"
                    className="h-40 w-40 rounded-lg border border-[var(--border-default)] bg-white p-2"
                  />
                  <div className="space-y-2 text-xs">
                    <p className="text-[var(--text-secondary)]">
                      Hoặc nhập khóa thủ công (Secret):
                    </p>
                    <code className="block break-all rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-[var(--text-primary)]">
                      {enrollData.secret}
                    </code>
                  </div>
                </div>
              </div>
            )}

            {(enrollData || challengeFactorId) && (
              <form
                onSubmit={(e) => void handleVerifyMfa(e)}
                className="space-y-3 rounded-xl border border-[var(--border-default)] p-4"
              >
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {enrollData
                    ? 'Bước 2: Nhập mã 6 chữ số để hoàn tất kích hoạt'
                    : 'Nhập mã OTP 6 chữ số để nâng cấp phiên lên AAL2'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <div className="flex-1 min-w-[180px]">
                    <Input
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                      placeholder="123456"
                      maxLength={8}
                      required
                    />
                  </div>
                  <Button type="submit" loading={mfaLoading}>
                    Xác nhận mã OTP
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
