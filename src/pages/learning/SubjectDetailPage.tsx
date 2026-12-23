import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Clock,
  Eye,
  FileQuestion,
  FileText,
  GraduationCap,
  History,
  Layers,
  Play,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Pagination,
  Skeleton,
  Tabs,
} from '@/components/ui';
import { ChapterDetailView, DocumentViewerModal } from '@/components/learning';
import { useToast } from '@/contexts/ToastContext';
import {
  useChapters,
  useExamMutations,
  useExams,
  useQuestions,
  useStudyDocuments,
  useSubject,
  useSubjectStats,
  useUserExamAttempts,
} from '@/hooks';
import type { Exam, ExamArea, StudyDocument } from '@/types/domain';
import {
  formatDateTimeVi,
  formatFileSize,
  formatScore,
} from '@/utils/formatters';

const AREA_META: Record<ExamArea, { label: string; description: string }> = {
  tp1: {
    label: 'TP1',
    description: 'Kiểm tra thành phần 1 — phạm vi chương do quản trị viên cấu hình.',
  },
  tp2: {
    label: 'TP2',
    description: 'Kiểm tra thành phần 2 — phạm vi chương do quản trị viên cấu hình.',
  },
  tp3: {
    label: 'TP3',
    description: 'Kiểm tra thành phần 3 — phạm vi chương do quản trị viên cấu hình.',
  },
  final: {
    label: 'Kết thúc học phần',
    description: 'Đề thi tổng hợp kết thúc học phần — chấm điểm chính thức trên máy chủ.',
  },
};

const QUESTION_TYPE_LABELS: Record<string, string> = {
  single_choice: 'Trắc nghiệm 1 đáp án',
  multiple_choice: 'Nhiều đáp án',
  true_false: 'Đúng / Sai',
  fill_blank: 'Điền khuyết',
  essay: 'Tự luận',
  case_study: 'Tình huống',
  image_based: 'Hình ảnh',
  formula_based: 'Công thức',
};

const DIFFICULTY_LABELS: Record<string, string> = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
  mixed: 'Tổng hợp',
};

export function SubjectDetailPage() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('overview');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [viewerDoc, setViewerDoc] = useState<StudyDocument | null>(null);
  const [questionPage, setQuestionPage] = useState(1);
  const [startingExamId, setStartingExamId] = useState<string | null>(null);

  const {
    data: subject,
    isLoading: subjectLoading,
    isError: subjectError,
    error: subjectErrObj,
    refetch: refetchSubject,
  } = useSubject(subjectId);
  const { data: stats } = useSubjectStats(subjectId);
  const { data: chapters = [], isLoading: chaptersLoading } = useChapters(subjectId);
  const { data: documents = [], isLoading: docsLoading } = useStudyDocuments({
    subjectId: subjectId || undefined,
  });
  const { data: allSubjectExams = [], isLoading: examsLoading } = useExams({
    subjectId: subjectId || undefined,
  });
  const { data: questionsPage, isLoading: questionsLoading } = useQuestions({
    subjectId: subjectId || undefined,
    status: 'approved',
    page: questionPage,
    pageSize: 10,
  });
  const { data: userAttempts = [], isLoading: attemptsLoading } = useUserExamAttempts();
  const { startAttempt } = useExamMutations();

  // Sync ?chapter= or ?tab= query param
  const queryChapter = searchParams.get('chapter');
  const queryTab = searchParams.get('tab');

  useEffect(() => {
    if (queryTab) {
      setActiveTab(queryTab);
    }
  }, [queryTab]);

  useEffect(() => {
    if (queryChapter && chapters.some((c) => c.id === queryChapter)) {
      setSelectedChapterId(queryChapter);
      setActiveTab('chapters');
      const next = new URLSearchParams(searchParams);
      next.delete('chapter');
      setSearchParams(next, { replace: true });
    } else if (!selectedChapterId && chapters.length > 0) {
      setSelectedChapterId(chapters[0].id);
    }
  }, [chapters, queryChapter, searchParams, selectedChapterId, setSearchParams]);

  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );

  const selectedChapter = useMemo(
    () => chapters.find((c) => c.id === selectedChapterId) ?? chapters[0] ?? null,
    [chapters, selectedChapterId]
  );

  const examsByArea = useMemo(() => {
    const grouped: Record<ExamArea, Exam[]> = {
      tp1: [],
      tp2: [],
      tp3: [],
      final: [],
    };
    for (const ex of allSubjectExams) {
      if (grouped[ex.exam_area]) {
        grouped[ex.exam_area].push(ex);
      }
    }
    return grouped;
  }, [allSubjectExams]);

  const subjectAttemptHistory = useMemo(() => {
    const examIds = new Set(allSubjectExams.map((e) => e.id));
    return userAttempts.filter(
      (a) => examIds.has(a.exam_id) || a.exam?.subject_id === subjectId
    );
  }, [allSubjectExams, subjectId, userAttempts]);

  const subjectExamStats = useMemo(() => {
    const graded = subjectAttemptHistory.filter((a) => a.status === 'graded' && a.score !== null);
    const scores = graded.map((a) => Number(a.score ?? 0));
    const avg =
      scores.length > 0
        ? Number((scores.reduce((acc, v) => acc + v, 0) / scores.length).toFixed(2))
        : null;
    const best = scores.length > 0 ? Math.max(...scores) : null;
    const passed = graded.filter((a) => a.passed === true).length;
    const passRate = graded.length > 0 ? Math.round((passed / graded.length) * 100) : null;
    return {
      totalAttempts: subjectAttemptHistory.length,
      gradedCount: graded.length,
      averageScore: avg,
      bestScore: best,
      passRate,
    };
  }, [subjectAttemptHistory]);

  const handleStartExam = async (exam: Exam, chosenMode?: 'practice' | 'exam') => {
    setStartingExamId(exam.id);
    try {
      const attempt = await startAttempt.mutateAsync({
        examId: exam.id,
        mode: chosenMode ?? exam.exam_mode,
      });
      navigate(`/exams/${attempt.id}/take`);
    } catch (err) {
      showToast({
        title: 'Không thể bắt đầu bài thi',
        description: err instanceof Error ? err.message : 'Vui lòng kiểm tra điều kiện mở đề.',
        variant: 'error',
      });
    } finally {
      setStartingExamId(null);
    }
  };

  if (subjectLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (subjectError) {
    return (
      <ErrorState
        message={
          subjectErrObj instanceof Error ? subjectErrObj.message : 'Không thể tải môn học.'
        }
        onRetry={() => void refetchSubject()}
      />
    );
  }

  if (!subject) {
    return (
      <EmptyState
        title="Không tìm thấy môn học"
        description="Học phần này không tồn tại hoặc đã bị ẩn khỏi chương trình."
        action={
          <Link to="/subjects">
            <Button variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />}>
              Quay lại danh sách môn học
            </Button>
          </Link>
        }
      />
    );
  }

  const tabItems = [
    { id: 'overview', label: 'Tổng quan', icon: <BookOpen className="h-3.5 w-3.5" /> },
    {
      id: 'chapters',
      label: 'Chương học',
      badge: chapters.length,
      icon: <Layers className="h-3.5 w-3.5" />,
    },
    {
      id: 'documents',
      label: 'Tài liệu',
      badge: documents.length,
      icon: <FileText className="h-3.5 w-3.5" />,
    },
    { id: 'tp1', label: 'TP1', badge: examsByArea.tp1.length },
    { id: 'tp2', label: 'TP2', badge: examsByArea.tp2.length },
    { id: 'tp3', label: 'TP3', badge: examsByArea.tp3.length },
    { id: 'final', label: 'Kết thúc học phần', badge: examsByArea.final.length },
    {
      id: 'questions',
      label: 'Ngân hàng câu hỏi',
      badge: stats?.questionCount ?? 0,
      icon: <FileQuestion className="h-3.5 w-3.5" />,
    },
    {
      id: 'history',
      label: 'Lịch sử làm bài',
      badge: subjectAttemptHistory.length,
      icon: <History className="h-3.5 w-3.5" />,
    },
    { id: 'stats', label: 'Thống kê', icon: <BarChart3 className="h-3.5 w-3.5" /> },
  ];

  const renderExamArea = (area: ExamArea) => {
    const meta = AREA_META[area];
    const list = examsByArea[area];

    return (
      <div className="space-y-4">
        <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Khu vực ôn thi: {meta.label}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">{meta.description}</p>
          </div>
          <Link to={`/exams?subjectId=${subject.id}&area=${area}`}>
            <Button size="sm" variant="outline">
              Mở trong Trung tâm ôn thi
            </Button>
          </Link>
        </Card>

        {examsLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : list.length === 0 ? (
          <EmptyState
            icon={<GraduationCap className="h-6 w-6" />}
            title={`Chưa có đề thi cho mục ${meta.label}`}
            description="Quản trị viên có thể cấu hình đề thi và chọn phạm vi chương độc lập cho khu vực này."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {list.map((exam) => {
              const scopeLabels =
                exam.chapter_ids.length === 0
                  ? 'Toàn bộ các chương'
                  : exam.chapter_ids
                      .map((cid) => {
                        const ch = chapterMap.get(cid);
                        return ch ? `Chương ${ch.chapter_number}` : 'Chương đã chọn';
                      })
                      .join(', ');

              const inProgressAttempt = subjectAttemptHistory.find(
                (a) => a.exam_id === exam.id && a.status === 'in_progress'
              );

              return (
                <Card key={exam.id} className="flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="primary">{meta.label}</Badge>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="neutral">
                          {exam.exam_mode === 'practice' ? 'Luyện tập' : 'Chế độ Thi'}
                        </Badge>
                        <Badge variant="neutral">
                          {DIFFICULTY_LABELS[exam.difficulty] ?? exam.difficulty}
                        </Badge>
                      </div>
                    </div>

                    <h4 className="text-base font-semibold text-[var(--text-primary)]">
                      {exam.title}
                    </h4>
                    {exam.description && (
                      <p className="text-xs text-[var(--text-secondary)]">{exam.description}</p>
                    )}

                    <div className="rounded-lg bg-[var(--bg-muted)]/60 p-2.5 text-xs space-y-1">
                      <p>
                        <span className="font-semibold text-[var(--text-primary)]">
                          Phạm vi chương:
                        </span>{' '}
                        <span className="text-[var(--text-secondary)]">{scopeLabels}</span>
                      </p>
                      <p className="text-[var(--text-secondary)]">
                        {exam.question_count} câu • {exam.duration_minutes} phút • Điểm đạt:{' '}
                        {exam.passing_score}/10
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] pt-3">
                    {inProgressAttempt ? (
                      <Link to={`/exams/${inProgressAttempt.id}/take`}>
                        <Button size="sm" variant="primary" leftIcon={<Play className="h-3.5 w-3.5" />}>
                          Tiếp tục bài đang làm
                        </Button>
                      </Link>
                    ) : (
                      <Button
                        size="sm"
                        loading={startingExamId === exam.id}
                        leftIcon={<Play className="h-3.5 w-3.5" />}
                        onClick={() => void handleStartExam(exam)}
                      >
                        {exam.exam_mode === 'practice' ? 'Bắt đầu luyện tập' : 'Bắt đầu làm bài'}
                      </Button>
                    )}

                    <Link to={`/exams?subjectId=${subject.id}&area=${area}&exam=${exam.id}`}>
                      <Button size="sm" variant="ghost">
                        Chi tiết đề
                      </Button>
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Subject Header */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/subjects"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--color-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Môn học
              </Link>
              <Badge variant="primary">{subject.code}</Badge>
              <Badge variant="neutral">{subject.category}</Badge>
              <Badge variant="neutral">{subject.credits} tín chỉ</Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {subject.name}
            </h1>
            {subject.description && (
              <p className="max-w-3xl text-sm text-[var(--text-secondary)]">
                {subject.description}
              </p>
            )}
          </div>
        </div>

        <Tabs items={tabItems} activeTab={activeTab} onChange={setActiveTab} />
      </Card>

      {/* 1. Tổng quan */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card padding="sm">
              <p className="text-xs text-[var(--text-secondary)]">Số chương học</p>
              <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                {stats?.chapterCount ?? chapters.length}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-[var(--text-secondary)]">Ngân hàng câu hỏi</p>
              <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                {stats?.questionCount ?? 0} câu
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-[var(--text-secondary)]">Tài liệu &amp; Flashcard</p>
              <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                {stats?.documentCount ?? documents.length} tài liệu • {stats?.flashcardCount ?? 0} thẻ
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-[var(--text-secondary)]">Đề thi mở</p>
              <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                {stats?.examCount ?? allSubjectExams.length} đề thi
              </p>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="space-y-3">
              <CardHeader title="Lộ trình chương học" subtitle="Chọn chương để xem lý thuyết & công thức" />
              {chapters.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  Môn học này chưa có chương mẫu. Quản trị viên có thể bổ sung chương mới.
                </p>
              ) : (
                <div className="space-y-2">
                  {chapters.slice(0, 5).map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setSelectedChapterId(ch.id);
                        setActiveTab('chapters');
                      }}
                      className="flex w-full items-center justify-between rounded-lg border border-[var(--border-default)] px-3 py-2 text-left text-sm hover:border-[var(--color-primary)] hover:bg-[var(--bg-muted)]/40"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        Chương {ch.chapter_number}: {ch.title}
                      </span>
                      <span className="text-xs text-[var(--color-primary)]">Học →</span>
                    </button>
                  ))}
                  {chapters.length > 5 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setActiveTab('chapters')}
                    >
                      Xem tất cả {chapters.length} chương
                    </Button>
                  )}
                </div>
              )}
            </Card>

            <Card className="space-y-3">
              <CardHeader title="Khu vực ôn thi nhanh" subtitle="TP1, TP2, TP3 & Kết thúc học phần" />
              <div className="grid grid-cols-2 gap-2.5">
                {(['tp1', 'tp2', 'tp3', 'final'] as ExamArea[]).map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setActiveTab(area)}
                    className="rounded-xl border border-[var(--border-default)] p-3 text-left transition-colors hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-light)]/30"
                  >
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {AREA_META[area].label}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {examsByArea[area].length} đề thi sẵn sàng
                    </p>
                  </button>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* 2. Chương học */}
      {activeTab === 'chapters' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Card className="space-y-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Danh sách chương ({chapters.length})
              </h3>
              {chaptersLoading ? (
                <Skeleton className="h-40 w-full" />
              ) : chapters.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">Chưa có chương nào.</p>
              ) : (
                <div className="space-y-1.5">
                  {chapters.map((ch) => {
                    const active = selectedChapter?.id === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setSelectedChapterId(ch.id)}
                        className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]/50 text-[var(--color-primary)]'
                            : 'border-[var(--border-default)] hover:bg-[var(--bg-muted)]'
                        }`}
                      >
                        <p className="text-xs font-semibold">Chương {ch.chapter_number}</p>
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                          {ch.title}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          <div className="lg:col-span-8">
            {selectedChapter ? (
              <ChapterDetailView
                chapter={selectedChapter}
                subjectId={subject.id}
                onOpenDocument={(doc) => setViewerDoc(doc)}
              />
            ) : (
              <EmptyState
                title="Chọn một chương học"
                description="Chọn chương ở danh sách bên trái để xem lý thuyết, công thức, bài tập và tài liệu."
              />
            )}
          </div>
        </div>
      )}

      {/* 3. Tài liệu */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Tài liệu môn {subject.name}
            </h3>
            <Link to="/documents">
              <Button size="sm" variant="outline">
                Quản lý &amp; Tải lên tài liệu
              </Button>
            </Link>
          </div>

          {docsLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : documents.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title="Chưa có tài liệu cho môn học này"
              description="Truy cập Thư viện tài liệu để tải lên giáo trình hoặc slide."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {documents.map((doc) => (
                <Card key={doc.id} className="flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <Badge variant="primary">{doc.file_ext.toUpperCase()}</Badge>
                      <span className="text-xs text-[var(--text-secondary)]">
                        {formatFileSize(doc.file_size_bytes)}
                      </span>
                    </div>
                    <h4 className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                      {doc.title}
                    </h4>
                    {doc.description && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)] line-clamp-2">
                        {doc.description}
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    onClick={() => setViewerDoc(doc)}
                  >
                    Đọc &amp; Chat AI
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4, 5, 6, 7: TP1, TP2, TP3, Kết thúc học phần */}
      {(activeTab === 'tp1' ||
        activeTab === 'tp2' ||
        activeTab === 'tp3' ||
        activeTab === 'final') &&
        renderExamArea(activeTab)}

      {/* 8. Ngân hàng câu hỏi */}
      {activeTab === 'questions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Ngân hàng câu hỏi — {subject.name}
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Các câu hỏi đã được kiểm duyệt thuộc môn học này.
              </p>
            </div>
            <Link to={`/questions?subjectId=${subject.id}`}>
              <Button size="sm">Mở Ngân hàng câu hỏi đầy đủ</Button>
            </Link>
          </div>

          {questionsLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : !questionsPage || questionsPage.items.length === 0 ? (
            <EmptyState
              icon={<FileQuestion className="h-6 w-6" />}
              title="Chưa có câu hỏi được duyệt cho môn này"
              description="Quản trị viên hoặc giảng viên có thể thêm hoặc import câu hỏi trong Ngân hàng câu hỏi."
            />
          ) : (
            <>
              <div className="space-y-3">
                {questionsPage.items.map((q) => {
                  const ch = q.chapter_id ? chapterMap.get(q.chapter_id) : undefined;
                  return (
                    <Card key={q.id} padding="sm" className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="primary">
                            {QUESTION_TYPE_LABELS[q.question_type] ?? q.question_type}
                          </Badge>
                          <Badge variant="neutral">
                            {DIFFICULTY_LABELS[q.difficulty] ?? q.difficulty}
                          </Badge>
                          {ch && <Badge variant="neutral">Chương {ch.chapter_number}</Badge>}
                        </div>
                        <Link
                          to={`/questions?subjectId=${subject.id}&highlight=${q.id}`}
                          className="text-xs font-medium text-[var(--color-primary)] hover:underline"
                        >
                          Xem chi tiết →
                        </Link>
                      </div>
                      <p className="text-sm text-[var(--text-primary)]">{q.stem}</p>
                    </Card>
                  );
                })}
              </div>

              <Pagination
                page={questionsPage.page}
                totalPages={Math.max(1, Math.ceil(questionsPage.total / questionsPage.pageSize))}
                totalItems={questionsPage.total}
                onPageChange={setQuestionPage}
              />
            </>
          )}
        </div>
      )}

      {/* 9. Lịch sử làm bài */}
      {activeTab === 'history' && (
        <Card className="space-y-4">
          <CardHeader
            title="Lịch sử làm bài môn học"
            subtitle="Xem lại bài thi đã nộp hoặc tiếp tục bài đang làm dở"
          />

          {attemptsLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : subjectAttemptHistory.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-6 w-6" />}
              title="Bạn chưa có lượt làm bài nào ở môn này"
              description="Hãy chọn TP1, TP2, TP3 hoặc Kết thúc học phần để bắt đầu ôn thi."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-default)] text-xs text-[var(--text-secondary)]">
                    <th className="py-2.5 pr-4 font-medium">Đề thi</th>
                    <th className="py-2.5 pr-4 font-medium">Chế độ</th>
                    <th className="py-2.5 pr-4 font-medium">Trạng thái</th>
                    <th className="py-2.5 pr-4 font-medium">Điểm số</th>
                    <th className="py-2.5 pr-4 font-medium">Thời gian</th>
                    <th className="py-2.5 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-default)]">
                  {subjectAttemptHistory.map((att) => (
                    <tr key={att.id}>
                      <td className="py-3 pr-4 font-medium text-[var(--text-primary)]">
                        {att.exam?.title ?? 'Đề thi'}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="neutral">
                          {att.mode === 'practice' ? 'Luyện tập' : 'Thi'}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge
                          variant={
                            att.status === 'graded'
                              ? att.passed
                                ? 'success'
                                : 'warning'
                              : att.status === 'in_progress'
                                ? 'primary'
                                : 'neutral'
                          }
                        >
                          {att.status === 'graded'
                            ? att.passed
                              ? 'Đạt'
                              : 'Chưa đạt'
                            : att.status === 'in_progress'
                              ? 'Đang làm'
                              : att.status}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 font-semibold text-[var(--text-primary)]">
                        {formatScore(att.score, att.max_score)}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[var(--text-secondary)]">
                        {formatDateTimeVi(att.started_at)}
                      </td>
                      <td className="py-3 text-right">
                        {att.status === 'in_progress' ? (
                          <Link to={`/exams/${att.id}/take`}>
                            <Button size="sm">Tiếp tục</Button>
                          </Link>
                        ) : (
                          <Link to={`/exams/${att.id}/review`}>
                            <Button size="sm" variant="outline">
                              Xem lại
                            </Button>
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* 10. Thống kê */}
      {activeTab === 'stats' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card padding="sm">
              <p className="text-xs text-[var(--text-secondary)]">Tổng lượt thi đã làm</p>
              <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                {subjectExamStats.totalAttempts}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-[var(--text-secondary)]">Điểm trung bình</p>
              <p className="mt-1 text-2xl font-bold text-[var(--color-primary)]">
                {formatScore(subjectExamStats.averageScore)}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-[var(--text-secondary)]">Điểm cao nhất</p>
              <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                {formatScore(subjectExamStats.bestScore)}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-[var(--text-secondary)]">Tỷ lệ đạt</p>
              <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                {subjectExamStats.passRate !== null ? `${subjectExamStats.passRate}%` : '—'}
              </p>
            </Card>
          </div>

          <Card className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)]">
                <Award className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Tài nguyên học tập của môn {subject.code}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {stats?.chapterCount ?? 0} chương • {stats?.glossaryCount ?? 0} thuật ngữ •{' '}
                  {stats?.flashcardCount ?? 0} thẻ Flashcard • {stats?.questionCount ?? 0} câu hỏi
                </p>
              </div>
            </div>
            <Link to="/analytics">
              <Button size="sm" variant="outline">
                Xem phân tích toàn khóa
              </Button>
            </Link>
          </Card>
        </div>
      )}

      <DocumentViewerModal
        document={viewerDoc}
        open={Boolean(viewerDoc)}
        onClose={() => setViewerDoc(null)}
      />
    </div>
  );
}
