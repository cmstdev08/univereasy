import { useEffect, useMemo, useState } from 'react';
import { Sparkles, Wand2 } from 'lucide-react';
import { Badge, Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { useExamMutations, useExamQuestions } from '@/hooks/useExams';
import { useQuestions } from '@/hooks/useQuestions';
import { useChapters, useSubjects } from '@/hooks/useSubjects';
import type {
  AnswerDisplayMode,
  Exam,
  ExamArea,
  ExamDifficultyFilter,
  ExamMode,
} from '@/types/domain';

export interface ExamConfigModalProps {
  open: boolean;
  onClose: () => void;
  exam?: Exam | null;
  defaultSubjectId?: string;
  defaultExamArea?: ExamArea;
}

function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function ExamConfigModal({
  open,
  onClose,
  exam,
  defaultSubjectId,
  defaultExamArea = 'tp1',
}: ExamConfigModalProps) {
  const { showToast } = useToast();
  const { data: subjects = [] } = useSubjects();
  const { create, update, setQuestions } = useExamMutations();

  const [subjectId, setSubjectId] = useState<string>('');
  const [examArea, setExamArea] = useState<ExamArea>(defaultExamArea);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [chapterIds, setChapterIds] = useState<string[]>([]);
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [passingScore, setPassingScore] = useState<string>('5');
  const [difficulty, setDifficulty] = useState<ExamDifficultyFilter>('mixed');
  const [examMode, setExamMode] = useState<ExamMode>('exam');
  const [answerDisplayMode, setAnswerDisplayMode] =
    useState<AnswerDisplayMode>('after_submit');
  const [maxAttempts, setMaxAttempts] = useState<string>('');
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [autoSubmitOnTimeout, setAutoSubmitOnTimeout] = useState(true);
  const [isPublished, setIsPublished] = useState(true);
  const [openAt, setOpenAt] = useState('');
  const [closeAt, setCloseAt] = useState('');
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);

  const effectiveSubjectId = subjectId || subjects[0]?.id || '';
  const { data: chapters = [] } = useChapters(effectiveSubjectId || undefined);
  const { data: existingExamQuestions = [] } = useExamQuestions(exam?.id);
  const { data: candidatePool } = useQuestions({
    subjectId: effectiveSubjectId || undefined,
    difficulty: difficulty === 'mixed' ? 'all' : difficulty,
    status: 'approved',
    page: 1,
    pageSize: 100,
  });

  useEffect(() => {
    if (!open) return;
    if (exam) {
      setSubjectId(exam.subject_id);
      setExamArea(exam.exam_area);
      setTitle(exam.title);
      setDescription(exam.description ?? '');
      setChapterIds(exam.chapter_ids ?? []);
      setQuestionCount(exam.question_count);
      setDurationMinutes(exam.duration_minutes);
      setPassingScore(String(exam.passing_score));
      setDifficulty(exam.difficulty);
      setExamMode(exam.exam_mode);
      setAnswerDisplayMode(exam.answer_display_mode);
      setMaxAttempts(exam.max_attempts ? String(exam.max_attempts) : '');
      setShuffleQuestions(exam.shuffle_questions);
      setShuffleOptions(exam.shuffle_options);
      setAutoSubmitOnTimeout(exam.auto_submit_on_timeout);
      setIsPublished(exam.is_published);
      setOpenAt(toLocalInputValue(exam.open_at));
      setCloseAt(toLocalInputValue(exam.close_at));
    } else {
      setSubjectId(defaultSubjectId || subjects[0]?.id || '');
      setExamArea(defaultExamArea);
      setTitle('');
      setDescription('');
      setChapterIds([]);
      setQuestionCount(20);
      setDurationMinutes(45);
      setPassingScore('5');
      setDifficulty('mixed');
      setExamMode('exam');
      setAnswerDisplayMode('after_submit');
      setMaxAttempts('');
      setShuffleQuestions(true);
      setShuffleOptions(true);
      setAutoSubmitOnTimeout(true);
      setIsPublished(true);
      setOpenAt('');
      setCloseAt('');
      setSelectedQuestionIds([]);
    }
  }, [defaultExamArea, defaultSubjectId, exam, open, subjects]);

  useEffect(() => {
    if (exam && existingExamQuestions.length > 0) {
      setSelectedQuestionIds(existingExamQuestions.map((item) => item.question_id));
    }
  }, [exam, existingExamQuestions]);

  const scopedCandidateQuestions = useMemo(() => {
    const items = candidatePool?.items ?? [];
    if (chapterIds.length === 0) return items;
    const allowed = new Set(chapterIds);
    return items.filter((q) => q.chapter_id && allowed.has(q.chapter_id));
  }, [candidatePool?.items, chapterIds]);

  const toggleChapter = (chapterId: string) => {
    setChapterIds((prev) =>
      prev.includes(chapterId)
        ? prev.filter((id) => id !== chapterId)
        : [...prev, chapterId]
    );
  };

  const handleAutoPickQuestions = () => {
    if (scopedCandidateQuestions.length === 0) {
      showToast({
        title: 'Chưa có câu hỏi phù hợp',
        description: 'Không tìm thấy câu hỏi đã duyệt trong phạm vi chương và độ khó đã chọn.',
        variant: 'warning',
      });
      return;
    }
    const pool = [...scopedCandidateQuestions];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const picked = pool.slice(0, Math.max(1, questionCount)).map((q) => q.id);
    setSelectedQuestionIds(picked);
    showToast({
      title: `Đã chọn tự động ${picked.length} câu hỏi`,
      description: 'Bạn có thể lưu đề thi để cố định bộ câu hỏi này hoặc để hệ thống bốc ngẫu nhiên khi thi.',
      variant: 'success',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSubjectId) {
      showToast({ title: 'Vui lòng chọn môn học', variant: 'warning' });
      return;
    }
    if (!title.trim()) {
      showToast({ title: 'Vui lòng nhập tên kỳ thi', variant: 'warning' });
      return;
    }

    const parsedMaxAttempts = maxAttempts.trim() ? Number(maxAttempts) : null;
    if (parsedMaxAttempts !== null && (!Number.isInteger(parsedMaxAttempts) || parsedMaxAttempts < 1)) {
      showToast({ title: 'Số lần làm tối đa phải là số nguyên >= 1', variant: 'warning' });
      return;
    }

    const parsedPassingScore =
      passingScore.trim() !== '' && !Number.isNaN(Number(passingScore))
        ? Number(passingScore)
        : 5;

    const payload = {
      subject_id: effectiveSubjectId,
      exam_area: examArea,
      title: title.trim(),
      description: description.trim() || null,
      chapter_ids: chapterIds,
      question_count: Math.max(1, Math.min(200, Number(questionCount) || 10)),
      duration_minutes: Math.max(1, Math.min(300, Number(durationMinutes) || 30)),
      passing_score: Math.max(0, Math.min(10, parsedPassingScore)),
      difficulty,
      exam_mode: examMode,
      answer_display_mode: answerDisplayMode,
      max_attempts: parsedMaxAttempts,
      shuffle_questions: shuffleQuestions,
      shuffle_options: shuffleOptions,
      auto_submit_on_timeout: autoSubmitOnTimeout,
      is_published: isPublished,
      open_at: openAt ? new Date(openAt).toISOString() : null,
      close_at: closeAt ? new Date(closeAt).toISOString() : null,
    };

    try {
      const saved = exam
        ? await update.mutateAsync({ id: exam.id, payload })
        : await create.mutateAsync(payload);

      if (selectedQuestionIds.length > 0 || (exam && existingExamQuestions.length > 0)) {
        await setQuestions.mutateAsync({
          examId: saved.id,
          items: selectedQuestionIds.map((qId) => ({ questionId: qId, points: 1 })),
        });
      }

      showToast({
        title: exam ? 'Đã cập nhật cấu hình kỳ thi' : 'Đã tạo kỳ thi mới',
        variant: 'success',
      });
      onClose();
    } catch (err) {
      showToast({
        title: 'Không thể lưu kỳ thi',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const saving = create.isPending || update.isPending || setQuestions.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={exam ? 'Cập nhật cấu hình kỳ thi' : 'Tạo đề thi mới (TP1 / TP2 / TP3 / Cuối kỳ)'}
      description="Admin/Giảng viên cấu hình phạm vi chương độc lập cho từng khu vực ôn thi."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Hủy bỏ
          </Button>
          <Button type="submit" form="exam-config-form" loading={saving}>
            {exam ? 'Lưu thay đổi' : 'Tạo kỳ thi'}
          </Button>
        </>
      }
    >
      <form id="exam-config-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Select
            label="Môn học"
            value={effectiveSubjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setChapterIds([]);
              setSelectedQuestionIds([]);
            }}
            options={subjects.map((s) => ({
              value: s.id,
              label: `${s.code} — ${s.name}`,
            }))}
          />
          <Select
            label="Khu vực ôn thi"
            value={examArea}
            onChange={(e) => setExamArea(e.target.value as ExamArea)}
            options={[
              { value: 'tp1', label: 'TP1 — Thành phần 1' },
              { value: 'tp2', label: 'TP2 — Thành phần 2' },
              { value: 'tp3', label: 'TP3 — Thành phần 3' },
              { value: 'final', label: 'Kết thúc học phần (Cuối kỳ)' },
            ]}
          />
        </div>

        <Input
          label="Tên đề thi / kỳ thi"
          placeholder="Ví dụ: Kiểm tra Thành phần 1 — Quản trị học"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        <Textarea
          label="Mô tả / Hướng dẫn"
          rows={2}
          placeholder="Phạm vi kiến thức, lưu ý làm bài..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        {/* Admin-configurable dynamic chapter scope */}
        <div className="rounded-xl border border-[var(--border-default)] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Phạm vi chương học (Admin tự cấu hình)
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Không chọn chương nào = lấy toàn bộ chương của môn học.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setChapterIds(chapters.map((c) => c.id))}
              >
                Chọn tất cả
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setChapterIds([])}
              >
                Toàn môn (Xóa chọn)
              </Button>
            </div>
          </div>

          {chapters.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Môn học này chưa có chương nào được tạo.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-40 overflow-y-auto pr-1">
              {chapters.map((ch) => {
                const checked = chapterIds.includes(ch.id);
                return (
                  <label
                    key={ch.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                      checked
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]/50 text-[var(--text-primary)]'
                        : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleChapter(ch.id)}
                      className="h-4 w-4 accent-[var(--color-primary)]"
                    />
                    <span className="truncate font-medium">
                      Chương {ch.chapter_number}: {ch.title}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Input
            label="Số câu hỏi"
            type="number"
            min={1}
            max={200}
            value={questionCount}
            onChange={(e) => setQuestionCount(Number(e.target.value))}
          />
          <Input
            label="Thời gian (phút)"
            type="number"
            min={1}
            max={300}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(Number(e.target.value))}
          />
          <Input
            label="Điểm đạt (/10)"
            type="number"
            step="0.5"
            min={0}
            max={10}
            value={passingScore}
            onChange={(e) => setPassingScore(e.target.value)}
          />
          <Input
            label="Số lần thi tối đa"
            type="number"
            min={1}
            placeholder="Không giới hạn"
            value={maxAttempts}
            onChange={(e) => setMaxAttempts(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Select
            label="Độ khó"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as ExamDifficultyFilter)}
            options={[
              { value: 'mixed', label: 'Hỗn hợp' },
              { value: 'easy', label: 'Dễ' },
              { value: 'medium', label: 'Trung bình' },
              { value: 'hard', label: 'Khó' },
            ]}
          />
          <Select
            label="Chế độ mặc định"
            value={examMode}
            onChange={(e) => setExamMode(e.target.value as ExamMode)}
            options={[
              { value: 'exam', label: 'Thi chính thức (chấm server)' },
              { value: 'practice', label: 'Luyện tập (xem đáp án ngay)' },
            ]}
          />
          <Select
            label="Hiển thị đáp án sau thi"
            value={answerDisplayMode}
            onChange={(e) => setAnswerDisplayMode(e.target.value as AnswerDisplayMode)}
            options={[
              { value: 'after_submit', label: 'Ngay sau khi nộp bài' },
              { value: 'immediate', label: 'Hiển thị trực tiếp (luyện tập)' },
              { value: 'after_close', label: 'Chỉ sau khi đóng đề thi' },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input
            label="Thời điểm mở đề"
            type="datetime-local"
            value={openAt}
            onChange={(e) => setOpenAt(e.target.value)}
          />
          <Input
            label="Thời điểm đóng đề"
            type="datetime-local"
            value={closeAt}
            onChange={(e) => setCloseAt(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: 'Trộn thứ tự câu hỏi',
              checked: shuffleQuestions,
              onChange: setShuffleQuestions,
            },
            {
              label: 'Trộn thứ tự đáp án',
              checked: shuffleOptions,
              onChange: setShuffleOptions,
            },
            {
              label: 'Tự nộp bài khi hết giờ',
              checked: autoSubmitOnTimeout,
              onChange: setAutoSubmitOnTimeout,
            },
            {
              label: 'Công bố cho sinh viên',
              checked: isPublished,
              onChange: setIsPublished,
            },
          ].map((toggle) => (
            <label
              key={toggle.label}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-default)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              <input
                type="checkbox"
                checked={toggle.checked}
                onChange={(e) => toggle.onChange(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
              <span>{toggle.label}</span>
            </label>
          ))}
        </div>

        {/* Auto-generate / pin question selection */}
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/30 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--color-primary)]" />
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Tạo bộ câu hỏi cố định (tùy chọn)
              </span>
              <Badge variant="neutral">
                Khả dụng: {scopedCandidateQuestions.length} câu
              </Badge>
              {selectedQuestionIds.length > 0 && (
                <Badge variant="primary">Đã ghim: {selectedQuestionIds.length} câu</Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              {selectedQuestionIds.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedQuestionIds([])}
                >
                  Dùng bốc ngẫu nhiên
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                leftIcon={<Wand2 className="h-3.5 w-3.5" />}
                onClick={handleAutoPickQuestions}
              >
                Tạo đề tự động ({questionCount} câu)
              </Button>
            </div>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Nếu không ghim danh sách cố định, hệ thống tự động chọn ngẫu nhiên câu hỏi đã duyệt thuộc phạm vi chương mỗi khi thí sinh bắt đầu thi.
          </p>
        </div>
      </form>
    </Modal>
  );
}
