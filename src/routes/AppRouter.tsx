import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { AppShell } from '@/components/layout';
import { Button, Card } from '@/components/ui';
import { AdminDashboardPage } from '@/pages/admin';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from '@/pages/auth';
import { DashboardPage } from '@/pages/dashboard';
import {
  ExamReviewPage,
  ExamsPage,
  ExamTakePage,
  QuestionBankPage,
} from '@/pages/exam';
import {
  DocumentsPage,
  FlashcardsPage,
  GlossaryPage,
  SubjectDetailPage,
  SubjectsPage,
} from '@/pages/learning';
import {
  AchievementsPage,
  NotesPage,
  SettingsPage,
} from '@/pages/personal';
import {
  AnalyticsPage,
  MusicLibraryPage,
  PlannerPage,
  WorkspacePage,
} from '@/pages/workspace';
import { AdminRoute } from './AdminRoute';
import { ProtectedRoute } from './ProtectedRoute';

function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center p-4">
      <Card padding="lg" className="max-w-md text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary-light)] text-[var(--color-primary)]">
          <Compass className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">
          404 — Không tìm thấy trang
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Đường dẫn bạn truy cập không tồn tại hoặc đã được di chuyển.
        </p>
        <Link to="/dashboard">
          <Button variant="primary">Quay về Tổng quan</Button>
        </Link>
      </Card>
    </div>
  );
}

export function AppRouter() {
  return (
    <Routes>
      {/* Public Auth Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Protected Application Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />

          {/* Learning */}
          <Route path="/subjects" element={<SubjectsPage />} />
          <Route path="/subjects/:subjectId" element={<SubjectDetailPage />} />
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/flashcards" element={<FlashcardsPage />} />
          <Route path="/glossary" element={<GlossaryPage />} />

          {/* Exam Center */}
          <Route path="/exams" element={<ExamsPage />} />
          <Route path="/exams/:attemptId/take" element={<ExamTakePage />} />
          <Route path="/exams/:attemptId/review" element={<ExamReviewPage />} />
          <Route path="/questions" element={<QuestionBankPage />} />

          {/* Study Workspace & Music */}
          <Route path="/workspace" element={<WorkspacePage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/planner" element={<PlannerPage />} />
          <Route path="/music" element={<MusicLibraryPage />} />

          {/* Personal */}
          <Route path="/notes" element={<NotesPage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/settings" element={<SettingsPage />} />

          {/* Admin (MFA AAL2 gated) */}
          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<AdminDashboardPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
