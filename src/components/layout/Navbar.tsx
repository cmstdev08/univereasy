import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  ChevronRight,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Shield,
  Sun,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useNotifications, useSignedUrl, useWorkspaceMutations } from '@/hooks';
import { formatRelativeTimeVi } from '@/utils/formatters';

export interface NavbarProps {
  onOpenMobileMenu: () => void;
  onOpenGlobalSearch: () => void;
}

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: 'Tổng quan',
  subjects: 'Môn học',
  documents: 'Thư viện tài liệu',
  flashcards: 'Flashcard',
  glossary: 'Từ điển thuật ngữ',
  exams: 'Trung tâm ôn thi',
  take: 'Làm bài thi',
  review: 'Xem lại bài làm',
  questions: 'Ngân hàng câu hỏi',
  workspace: 'Không gian học tập',
  analytics: 'Thống kê học tập',
  planner: 'Kế hoạch học tập',
  music: 'Thư viện nhạc',
  notes: 'Sổ tay cá nhân',
  achievements: 'Thành tích',
  settings: 'Hồ sơ & Cài đặt',
  admin: 'Quản trị hệ thống',
};

function getInitials(name?: string | null): string {
  if (!name) return 'ES';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function Navbar({ onOpenMobileMenu, onOpenGlobalSearch }: NavbarProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { profile, user, signOut } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { data: notifications = [], isLoading: notifLoading } = useNotifications(20);
  const { markRead, markAllRead } = useWorkspaceMutations();
  const { data: avatarUrl } = useSignedUrl('avatars', profile?.avatar_path);

  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const breadcrumbs = useMemo(() => {
    const parts = pathname.split('/').filter(Boolean);
    if (parts.length === 0) {
      return [{ label: 'Tổng quan', path: '/dashboard' }];
    }
    return parts.map((seg, idx) => {
      const path = `/${parts.slice(0, idx + 1).join('/')}`;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(seg);
      const label = SEGMENT_LABELS[seg] ?? (isUuid ? 'Chi tiết' : seg);
      return { label, path };
    });
  }, [pathname]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const displayName =
    profile?.full_name ||
    (typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '') ||
    user?.email ||
    'Sinh viên';

  const handleSignOut = async () => {
    setUserMenuOpen(false);
    await signOut();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-default)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur sm:px-6">
      {/* Left: Mobile Menu + Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Mở menu điều hướng"
          className="inline-flex lg:hidden rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
          <Link
            to="/dashboard"
            className="hidden sm:inline text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            ECON STUDY
          </Link>
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <Fragment key={crumb.path}>
                <ChevronRight className="hidden sm:inline h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                {isLast ? (
                  <span className="truncate font-semibold text-[var(--text-primary)]">
                    {crumb.label}
                  </span>
                ) : (
                  <Link
                    to={crumb.path}
                    className="truncate text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {crumb.label}
                  </Link>
                )}
              </Fragment>
            );
          })}
        </nav>
      </div>

      {/* Right: Search, Theme, Notifications, Avatar */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Global Search Trigger */}
        <button
          type="button"
          onClick={onOpenGlobalSearch}
          className="inline-flex items-center gap-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-muted)]/60 px-3 py-1.5 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--color-primary)] hover:text-[var(--text-primary)]"
          aria-label="Tìm kiếm nhanh (Ctrl+K)"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Tìm kiếm nhanh...</span>
          <kbd className="hidden md:inline-flex items-center rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium">
            Ctrl K
          </kbd>
        </button>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
          title={resolvedTheme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        {/* Notifications Popover */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Thông báo"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--color-primary)] px-1 text-[10px] font-semibold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="saltmoor-card absolute right-0 mt-2 w-80 max-w-[90vw] overflow-hidden shadow-lg z-40">
              <div className="flex items-center justify-between border-b border-[var(--border-default)] px-4 py-3">
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  Thông báo ({unreadCount} chưa đọc)
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllRead.mutate()}
                    disabled={markAllRead.isPending}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline disabled:opacity-50"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Đọc tất cả
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-default)]">
                {notifLoading ? (
                  <div className="px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
                    Đang tải thông báo...
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
                    Bạn chưa có thông báo nào.
                  </div>
                ) : (
                  notifications.map((notif) => (
                    <button
                      key={notif.id}
                      type="button"
                      onClick={() => {
                        if (!notif.is_read) {
                          markRead.mutate(notif.id);
                        }
                        if (notif.link_path) {
                          setNotifOpen(false);
                          navigate(notif.link_path);
                        }
                      }}
                      className={`w-full px-4 py-3 text-left transition-colors hover:bg-[var(--bg-muted)] ${
                        !notif.is_read ? 'bg-[var(--color-primary-light)]/35' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {notif.title}
                        </p>
                        {!notif.is_read && (
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--color-primary)]" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-2">
                        {notif.body}
                      </p>
                      <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                        {formatRelativeTimeVi(notif.created_at)}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Avatar & Dropdown */}
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setUserMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 rounded-full border border-[var(--border-default)] p-1 pr-2.5 hover:bg-[var(--bg-muted)]"
            aria-label="Menu tài khoản"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="h-7 w-7 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-primary)] text-xs font-semibold text-white">
                {getInitials(displayName)}
              </div>
            )}
            <span className="hidden sm:inline max-w-[120px] truncate text-xs font-medium text-[var(--text-primary)]">
              {displayName}
            </span>
          </button>

          {userMenuOpen && (
            <div className="saltmoor-card absolute right-0 mt-2 w-56 overflow-hidden py-1.5 shadow-lg z-40">
              <div className="border-b border-[var(--border-default)] px-3.5 py-2.5">
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {displayName}
                </p>
                <p className="truncate text-xs text-[var(--text-secondary)]">
                  {profile?.email ?? user?.email ?? ''}
                </p>
              </div>
              <Link
                to="/settings"
                onClick={() => setUserMenuOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
              >
                <Settings className="h-4 w-4 text-[var(--text-secondary)]" />
                Hồ sơ &amp; Cài đặt
              </Link>
              <Link
                to="/settings?tab=security"
                onClick={() => setUserMenuOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
              >
                <Shield className="h-4 w-4 text-[var(--text-secondary)]" />
                Bảo mật MFA
              </Link>
              <div className="my-1 border-t border-[var(--border-default)]" />
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-[var(--color-danger)] hover:bg-[var(--bg-muted)]"
              >
                <LogOut className="h-4 w-4" />
                Đăng xuất
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
