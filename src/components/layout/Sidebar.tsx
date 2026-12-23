import { NavLink } from 'react-router-dom';
import {
  Award,
  BarChart3,
  BookMarked,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileQuestion,
  FileText,
  GraduationCap,
  Headphones,
  Layers,
  LayoutDashboard,
  NotebookPen,
  Settings,
  ShieldCheck,
  Timer,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const BASE_NAV_GROUPS: NavGroup[] = [
  {
    title: 'Tổng quan',
    items: [
      { label: 'Tổng quan', to: '/dashboard', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Học tập',
    items: [
      { label: 'Môn học', to: '/subjects', icon: BookOpen },
      { label: 'Thư viện tài liệu', to: '/documents', icon: FileText },
      { label: 'Flashcard', to: '/flashcards', icon: Layers },
      { label: 'Từ điển thuật ngữ', to: '/glossary', icon: BookMarked },
    ],
  },
  {
    title: 'Trung tâm ôn thi',
    items: [
      { label: 'Trung tâm ôn thi', to: '/exams', icon: GraduationCap },
      { label: 'Ngân hàng câu hỏi', to: '/questions', icon: FileQuestion },
    ],
  },
  {
    title: 'Không gian học tập',
    items: [
      { label: 'Không gian học tập', to: '/workspace', icon: Timer },
      { label: 'Thống kê học tập', to: '/analytics', icon: BarChart3 },
      { label: 'Kế hoạch học tập', to: '/planner', icon: CalendarDays },
      { label: 'Thư viện nhạc', to: '/music', icon: Headphones },
    ],
  },
  {
    title: 'Cá nhân',
    items: [
      { label: 'Sổ tay cá nhân', to: '/notes', icon: NotebookPen },
      { label: 'Thành tích', to: '/achievements', icon: Award },
      { label: 'Hồ sơ & Cài đặt', to: '/settings', icon: Settings },
    ],
  },
];

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';

  const groups: NavGroup[] = isAdmin
    ? [
        ...BASE_NAV_GROUPS,
        {
          title: 'Quản trị',
          items: [{ label: 'Quản trị hệ thống', to: '/admin', icon: ShieldCheck }],
        },
      ]
    : BASE_NAV_GROUPS;

  const renderNavContent = (isMobileDrawer: boolean) => {
    const isCompact = !isMobileDrawer && collapsed;

    return (
      <div className="flex h-full flex-col bg-[var(--bg-surface)] border-r border-[var(--border-default)]">
        {/* Brand Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--border-default)] px-4">
          <NavLink
            to="/dashboard"
            onClick={isMobileDrawer ? onCloseMobile : undefined}
            className="flex items-center gap-2.5 min-w-0"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white font-bold text-sm">
              ES
            </div>
            {!isCompact && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-[var(--text-primary)]">
                  ECON STUDY
                </p>
                <p className="truncate text-[11px] text-[var(--text-secondary)]">
                  Học tập &amp; Ôn thi Kinh tế
                </p>
              </div>
            )}
          </NavLink>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Đóng thanh điều hướng"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              className="hidden lg:inline-flex rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav
          aria-label="Điều hướng chính"
          className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5"
        >
          {groups.map((group) => (
            <div key={group.title}>
              {!isCompact && (
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  {group.title}
                </p>
              )}
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        onClick={isMobileDrawer ? onCloseMobile : undefined}
                        title={isCompact ? item.label : undefined}
                        className={({ isActive }) =>
                          [
                            'flex items-center rounded-[10px] py-2 text-sm font-medium transition-colors',
                            isCompact ? 'justify-center px-2' : 'gap-3 px-3',
                            isActive
                              ? 'bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
                          ].join(' ')
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {!isCompact && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Footer compact role pill */}
        {!isCompact && profile && (
          <div className="shrink-0 border-t border-[var(--border-default)] px-4 py-3">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate text-[var(--text-secondary)]">Vai trò</span>
              <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 font-medium text-[var(--text-primary)]">
                {profile.role === 'admin'
                  ? 'Quản trị viên'
                  : profile.role === 'teacher'
                    ? 'Giảng viên'
                    : 'Sinh viên'}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Rail */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
