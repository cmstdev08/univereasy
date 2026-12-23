import { useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  FileText,
  HelpCircle,
  Music,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  DocumentAdminPanel,
  ExamAdminPanel,
  MusicAdminPanel,
  QuestionAdminPanel,
  SecurityOverviewPanel,
  SubjectAdminPanel,
  UserAdminPanel,
} from '@/components/admin';
import { Badge, Tabs } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';

type AdminTab =
  | 'subjects'
  | 'questions'
  | 'exams'
  | 'documents'
  | 'music'
  | 'users'
  | 'security';

export function AdminDashboardPage() {
  const { profile, aal } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('subjects');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[var(--text-primary)]">
              Quản trị hệ thống ECON STUDY
            </h1>
            <Badge variant="success">MFA {aal.toUpperCase()}</Badge>
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Quản trị viên: {profile?.full_name || profile?.email}. Mọi thao tác quan trọng đều được ghi nhận trong Audit Logs.
          </p>
        </div>
      </div>

      <Tabs
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as AdminTab)}
        items={[
          {
            id: 'subjects',
            label: 'Môn học & Chương',
            icon: <BookOpen className="h-4 w-4" />,
          },
          {
            id: 'questions',
            label: 'Ngân hàng câu hỏi',
            icon: <HelpCircle className="h-4 w-4" />,
          },
          {
            id: 'exams',
            label: 'Kỳ thi (TP1–Cuối kỳ)',
            icon: <ClipboardCheck className="h-4 w-4" />,
          },
          {
            id: 'documents',
            label: 'Tài liệu',
            icon: <FileText className="h-4 w-4" />,
          },
          {
            id: 'music',
            label: 'Thư viện nhạc',
            icon: <Music className="h-4 w-4" />,
          },
          {
            id: 'users',
            label: 'Người dùng & Quyền',
            icon: <Users className="h-4 w-4" />,
          },
          {
            id: 'security',
            label: 'Bảo mật & Audit',
            icon: <ShieldCheck className="h-4 w-4" />,
          },
        ]}
      />

      {activeTab === 'subjects' && <SubjectAdminPanel />}
      {activeTab === 'questions' && <QuestionAdminPanel />}
      {activeTab === 'exams' && <ExamAdminPanel />}
      {activeTab === 'documents' && <DocumentAdminPanel />}
      {activeTab === 'music' && <MusicAdminPanel />}
      {activeTab === 'users' && <UserAdminPanel />}
      {activeTab === 'security' && <SecurityOverviewPanel />}
    </div>
  );
}
