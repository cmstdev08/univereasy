import { useEffect, useState } from 'react';
import { AlertTriangle, ImagePlus, Plus, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Input,
  MathRenderer,
  Modal,
  Select,
  Textarea,
} from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { useDebounce } from '@/hooks/useDebounce';
import { useQuestionMutations, useStaffQuestionSolution } from '@/hooks/useQuestions';
import { checkQuestionDuplicates } from '@/services/questionService';
import { useSignedUrl } from '@/hooks/useSignedUrl';
import { useChapters, useSubjects } from '@/hooks/useSubjects';
import type { DuplicateMatch } from '@/utils/duplicateDetector';
import type {
  CorrectAnswerPayload,
  Question,
  QuestionDifficulty,
  QuestionOption,
  QuestionStatus,
  QuestionType,
} from '@/types/domain';

export interface QuestionEditorModalProps {
  open: boolean;
  onClose: () => void;
  question?: Question | null;
  defaultSubjectId?: string;
}

const DEFAULT_OPTIONS: QuestionOption[] = [
  { key: 'A', text: '' },
  { key: 'B', text: '' },
  { key: 'C', text: '' },
  { key: 'D', text: '' },
];

export function QuestionEditorModal({
  open,
  onClose,
  question,
  defaultSubjectId,
}: QuestionEditorModalProps) {
  const { showToast } = useToast();
  const { data: subjects = [] } = useSubjects();
  const { create, update } = useQuestionMutations();
  const { data: existingSolution } = useStaffQuestionSolution(
    question?.id,
    Boolean(open && question?.id)
  );

  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [questionType, setQuestionType] = useState<QuestionType>('single_choice');
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>('medium');
  const [status, setStatus] = useState<QuestionStatus>('approved');
  const [stem, setStem] = useState('');
  const [caseContext, setCaseContext] = useState('');
  const [formulaLatex, setFormulaLatex] = useState('');
  const [options, setOptions] = useState<QuestionOption[]>(DEFAULT_OPTIONS);
  const [singleCorrect, setSingleCorrect] = useState('A');
  const [multiCorrect, setMultiCorrect] = useState<string[]>(['A']);
  const [trueFalseCorrect, setTrueFalseCorrect] = useState<boolean>(true);
  const [acceptedAnswersText, setAcceptedAnswersText] = useState('');
  const [numericValue, setNumericValue] = useState('');
  const [tolerance, setTolerance] = useState('0.01');
  const [essayRubric, setEssayRubric] = useState('');
  const [essayKeywords, setEssayKeywords] = useState('');
  const [explanation, setExplanation] = useState('');
  const [knowledgePointsText, setKnowledgePointsText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [mediaPath, setMediaPath] = useState<string | null>(null);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [duplicateMatches, setDuplicateMatches] = useState<DuplicateMatch[]>([]);

  const effectiveSubjectId = subjectId || subjects[0]?.id || '';
  const { data: chapters = [] } = useChapters(effectiveSubjectId || undefined);
  const { data: signedMediaUrl } = useSignedUrl('study-materials', mediaPath);
  const debouncedStem = useDebounce(stem, 450);

  useEffect(() => {
    if (!open) return;
    if (question) {
      setSubjectId(question.subject_id);
      setChapterId(question.chapter_id ?? '');
      setQuestionType(question.question_type);
      setDifficulty(question.difficulty);
      setStatus(question.status);
      setStem(question.stem);
      setCaseContext(question.case_context ?? '');
      setFormulaLatex(question.formula_latex ?? '');
      const parsedOpts = Array.isArray(question.options)
        ? (question.options as unknown as QuestionOption[])
        : DEFAULT_OPTIONS;
      setOptions(parsedOpts.length > 0 ? parsedOpts : DEFAULT_OPTIONS);
      setTagsText((question.tags ?? []).join(', '));
      setMediaPath(question.media_path ?? null);
      setMediaFile(null);
    } else {
      setSubjectId(defaultSubjectId || subjects[0]?.id || '');
      setChapterId('');
      setQuestionType('single_choice');
      setDifficulty('medium');
      setStatus('approved');
      setStem('');
      setCaseContext('');
      setFormulaLatex('');
      setOptions(DEFAULT_OPTIONS);
      setSingleCorrect('A');
      setMultiCorrect(['A']);
      setTrueFalseCorrect(true);
      setAcceptedAnswersText('');
      setNumericValue('');
      setTolerance('0.01');
      setEssayRubric('');
      setEssayKeywords('');
      setExplanation('');
      setKnowledgePointsText('');
      setTagsText('');
      setMediaPath(null);
      setMediaFile(null);
    }
    setDuplicateMatches([]);
  }, [defaultSubjectId, open, question, subjects]);

  useEffect(() => {
    if (!existingSolution || !question) return;
    const ca = existingSolution.correct_answer as unknown as CorrectAnswerPayload;
    if (ca && typeof ca === 'object') {
      if ('value' in ca && typeof ca.value === 'boolean') {
        setTrueFalseCorrect(ca.value);
      } else if ('value' in ca && ca.value !== undefined) {
        const s = String(ca.value);
        if (question.question_type === 'true_false') {
          setTrueFalseCorrect(s.toLowerCase() === 'true' || s.toLowerCase() === 'đúng');
        } else {
          setSingleCorrect(s.toUpperCase());
        }
      }
      if ('values' in ca && Array.isArray(ca.values)) {
        setMultiCorrect(ca.values.map((v) => String(v).toUpperCase()));
      }
      if ('accepted' in ca && Array.isArray(ca.accepted)) {
        setAcceptedAnswersText(ca.accepted.join(' | '));
      }
      if ('numeric_value' in ca && ca.numeric_value !== null && ca.numeric_value !== undefined) {
        setNumericValue(String(ca.numeric_value));
      }
      if ('tolerance' in ca && ca.tolerance !== undefined) {
        setTolerance(String(ca.tolerance));
      }
      if ('rubric' in ca) {
        setEssayRubric(ca.rubric ?? '');
        setEssayKeywords((ca.keywords ?? []).join(' | '));
      }
    }
    setExplanation(existingSolution.explanation ?? '');
    setKnowledgePointsText((existingSolution.knowledge_points ?? []).join(' | '));
  }, [existingSolution, question]);

  // Live duplicate warning
  useEffect(() => {
    if (!open || !effectiveSubjectId || debouncedStem.trim().length < 10) {
      setDuplicateMatches([]);
      return;
    }
    let active = true;
    void checkQuestionDuplicates(
      effectiveSubjectId,
      { stem: debouncedStem, options },
      0.85
    )
      .then((matches) => {
        if (!active) return;
        setDuplicateMatches(
          matches.filter((m) => (question ? m.questionId !== question.id : true)).slice(0, 3)
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [debouncedStem, effectiveSubjectId, open, options, question]);

  const usesChoiceOptions = ['single_choice', 'multiple_choice', 'image_based'].includes(
    questionType
  ) || (questionType === 'case_study' && options.some((o) => o.text.trim()));

  const buildCorrectAnswerPayload = (): CorrectAnswerPayload => {
    switch (questionType) {
      case 'single_choice':
      case 'image_based':
        return { type: questionType, value: singleCorrect.toUpperCase() };
      case 'multiple_choice':
        return {
          type: 'multiple_choice',
          values: multiCorrect.length > 0 ? multiCorrect : ['A'],
        };
      case 'true_false':
        return { type: 'true_false', value: trueFalseCorrect };
      case 'fill_blank':
        return {
          type: 'fill_blank',
          accepted: acceptedAnswersText
            .split(/\||;/)
            .map((s) => s.trim())
            .filter(Boolean),
        };
      case 'formula_based':
        return {
          type: 'formula_based',
          accepted: acceptedAnswersText
            .split(/\||;/)
            .map((s) => s.trim())
            .filter(Boolean),
          numeric_value: numericValue.trim() ? Number(numericValue) : null,
          tolerance:
            tolerance.trim() !== '' && !Number.isNaN(Number(tolerance))
              ? Number(tolerance)
              : 0.01,
        };
      case 'case_study':
        if (options.some((o) => o.text.trim())) {
          return { type: 'case_study', value: singleCorrect.toUpperCase() };
        }
        return {
          type: 'case_study',
          accepted: acceptedAnswersText
            .split(/\||;/)
            .map((s) => s.trim())
            .filter(Boolean),
        };
      case 'essay':
        return {
          type: 'essay',
          rubric: essayRubric.trim() || 'Chấm theo lập luận kinh tế học.',
          keywords: essayKeywords
            .split(/\||;|,/)
            .map((s) => s.trim())
            .filter(Boolean),
        };
    }
  };

  const handleAddOption = () => {
    const nextKey = String.fromCharCode(65 + options.length);
    setOptions((prev) => [...prev, { key: nextKey, text: '' }]);
  };

  const handleRemoveOption = (idx: number) => {
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSubjectId || !stem.trim()) {
      showToast({ title: 'Vui lòng nhập môn học và nội dung câu hỏi', variant: 'warning' });
      return;
    }

    const cleanOptions = ['single_choice', 'multiple_choice', 'image_based', 'case_study'].includes(
      questionType
    )
      ? options
          .filter((o) => o.text.trim().length > 0)
          .map((o, idx) => ({
            key: (o.key || String.fromCharCode(65 + idx)).trim().toUpperCase(),
            text: o.text.trim(),
          }))
      : [];

    const payload = {
      subjectId: effectiveSubjectId,
      chapterId: chapterId || null,
      questionType,
      difficulty,
      status,
      stem: stem.trim(),
      options: cleanOptions,
      mediaPath,
      mediaFile,
      formulaLatex: formulaLatex.trim() || null,
      caseContext: caseContext.trim() || null,
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      correctAnswer: buildCorrectAnswerPayload(),
      explanation: explanation.trim(),
      knowledgePoints: knowledgePointsText
        .split(/\||;/)
        .map((k) => k.trim())
        .filter(Boolean),
    };

    try {
      if (question) {
        await update.mutateAsync({ id: question.id, input: payload });
        showToast({ title: 'Đã cập nhật câu hỏi', variant: 'success' });
      } else {
        await create.mutateAsync(payload);
        showToast({ title: 'Đã thêm câu hỏi mới', variant: 'success' });
      }
      onClose();
    } catch (err) {
      showToast({
        title: 'Không thể lưu câu hỏi',
        description: err instanceof Error ? err.message : 'Vui lòng kiểm tra lại dữ liệu.',
        variant: 'error',
      });
    }
  };

  const saving = create.isPending || update.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={question ? 'Chỉnh sửa câu hỏi' : 'Tạo câu hỏi mới'}
      description="Hỗ trợ đầy đủ 8 dạng câu hỏi, công thức KaTeX, hình ảnh minh họa và phát hiện trùng lặp."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Hủy bỏ
          </Button>
          <Button type="submit" form="question-editor-form" loading={saving}>
            {question ? 'Lưu cập nhật' : 'Tạo câu hỏi'}
          </Button>
        </>
      }
    >
      <form id="question-editor-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <Select
            label="Môn học"
            value={effectiveSubjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setChapterId('');
            }}
            options={subjects.map((s) => ({
              value: s.id,
              label: `${s.code} — ${s.name}`,
            }))}
          />
          <Select
            label="Chương học"
            value={chapterId}
            onChange={(e) => setChapterId(e.target.value)}
            placeholder="Chung cả môn"
            options={chapters.map((c) => ({
              value: c.id,
              label: `Chương ${c.chapter_number}: ${c.title}`,
            }))}
          />
          <Select
            label="Dạng câu hỏi"
            value={questionType}
            onChange={(e) => setQuestionType(e.target.value as QuestionType)}
            options={[
              { value: 'single_choice', label: 'Trắc nghiệm 1 đáp án' },
              { value: 'multiple_choice', label: 'Trắc nghiệm nhiều đáp án' },
              { value: 'true_false', label: 'Đúng / Sai' },
              { value: 'fill_blank', label: 'Điền khuyết' },
              { value: 'essay', label: 'Tự luận' },
              { value: 'case_study', label: 'Tình huống (Case Study)' },
              { value: 'image_based', label: 'Hình ảnh' },
              { value: 'formula_based', label: 'Công thức / Tính toán' },
            ]}
          />
          <div className="grid grid-cols-2 gap-2">
            <Select
              label="Độ khó"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty)}
              options={[
                { value: 'easy', label: 'Dễ' },
                { value: 'medium', label: 'Trung bình' },
                { value: 'hard', label: 'Khó' },
              ]}
            />
            <Select
              label="Trạng thái"
              value={status}
              onChange={(e) => setStatus(e.target.value as QuestionStatus)}
              options={[
                { value: 'approved', label: 'Đã duyệt' },
                { value: 'draft', label: 'Nháp' },
                { value: 'pending_ai', label: 'Chờ duyệt AI' },
                { value: 'archived', label: 'Lưu trữ' },
              ]}
            />
          </div>
        </div>

        {questionType === 'case_study' && (
          <Textarea
            label="Đoạn tình huống (Case context)"
            rows={3}
            placeholder="Mô tả bối cảnh doanh nghiệp, số liệu kinh tế..."
            value={caseContext}
            onChange={(e) => setCaseContext(e.target.value)}
          />
        )}

        <Textarea
          label="Nội dung câu hỏi"
          rows={3}
          placeholder="Nhập đề bài (hỗ trợ Markdown và $LaTeX$ nội dòng)..."
          value={stem}
          onChange={(e) => setStem(e.target.value)}
          required
        />

        {duplicateMatches.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Cảnh báo câu hỏi có thể trùng lặp ({duplicateMatches.length}):</span>
            </div>
            {duplicateMatches.map((m) => (
              <p key={m.questionId} className="truncate">
                • [{Math.round(m.similarity * 100)}%] {m.stem}
              </p>
            ))}
          </div>
        )}

        {/* Formula & Live LaTeX Preview */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Input
            label="Công thức LaTeX kèm theo (tùy chọn)"
            placeholder="Ví dụ: ROE = \\frac{LNST}{VCSH} \\times 100\\%"
            value={formulaLatex}
            onChange={(e) => setFormulaLatex(e.target.value)}
          />
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/40 p-3">
            <p className="mb-1 text-xs font-medium text-[var(--text-secondary)]">
              Xem trước công thức LaTeX
            </p>
            {formulaLatex.trim() ? (
              <MathRenderer formula={formulaLatex} displayMode />
            ) : (
              <span className="text-xs text-[var(--text-secondary)]">Chưa có công thức</span>
            )}
          </div>
        </div>

        {/* Media Upload */}
        <div className="rounded-xl border border-[var(--border-default)] p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-[var(--text-primary)]">
              Hình ảnh minh họa (questions/...)
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-default)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-muted)]">
              <ImagePlus className="h-4 w-4 text-[var(--color-primary)]" />
              <span>{mediaFile ? mediaFile.name : 'Chọn ảnh PNG / JPG'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => setMediaFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
          {signedMediaUrl && !mediaFile && (
            <img
              src={signedMediaUrl}
              alt="Ảnh câu hỏi hiện tại"
              className="max-h-36 rounded-lg object-contain"
            />
          )}
        </div>

        {/* Choice Options Editor */}
        {(usesChoiceOptions || questionType === 'case_study') && (
          <div className="rounded-xl border border-[var(--border-default)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Các phương án lựa chọn
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={handleAddOption}
              >
                Thêm đáp án
              </Button>
            </div>
            <div className="space-y-2">
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={opt.key}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, key: e.target.value.toUpperCase() } : item
                        )
                      )
                    }
                    className="saltmoor-input h-10 w-14 text-center text-sm font-semibold"
                    maxLength={3}
                  />
                  <Input
                    placeholder={`Nội dung đáp án ${opt.key}`}
                    value={opt.text}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, text: e.target.value } : item
                        )
                      )
                    }
                  />
                  {options.length > 2 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => handleRemoveOption(idx)}
                      aria-label="Xóa phương án"
                    >
                      <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Answer Key Configuration */}
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/30 p-3.5 space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-[var(--text-primary)]">
              Đáp án đúng & Lời giải
            </span>
            <Badge variant="primary">Lưu bảo mật trong question_solutions</Badge>
          </div>

          {(questionType === 'single_choice' ||
            questionType === 'image_based' ||
            (questionType === 'case_study' && options.some((o) => o.text.trim()))) && (
            <Select
              label="Đáp án đúng"
              value={singleCorrect}
              onChange={(e) => setSingleCorrect(e.target.value)}
              options={options.map((o) => ({
                value: o.key.toUpperCase(),
                label: `Đáp án ${o.key.toUpperCase()}`,
              }))}
            />
          )}

          {questionType === 'multiple_choice' && (
            <div className="flex flex-wrap gap-2">
              {options.map((o) => {
                const key = o.key.toUpperCase();
                const checked = multiCorrect.includes(key);
                return (
                  <label
                    key={key}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                      checked
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                        : 'border-[var(--border-default)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setMultiCorrect((prev) =>
                          prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
                        )
                      }
                      className="accent-[var(--color-primary)]"
                    />
                    <span>Đáp án {key}</span>
                  </label>
                );
              })}
            </div>
          )}

          {questionType === 'true_false' && (
            <Select
              label="Giá trị đúng"
              value={String(trueFalseCorrect)}
              onChange={(e) => setTrueFalseCorrect(e.target.value === 'true')}
              options={[
                { value: 'true', label: 'Đúng' },
                { value: 'false', label: 'Sai' },
              ]}
            />
          )}

          {(questionType === 'fill_blank' ||
            questionType === 'formula_based' ||
            (questionType === 'case_study' && !options.some((o) => o.text.trim()))) && (
            <div className="space-y-3">
              <Input
                label="Các đáp án chấp nhận (phân cách bằng |)"
                placeholder="Ví dụ: hoạch định | planning"
                value={acceptedAnswersText}
                onChange={(e) => setAcceptedAnswersText(e.target.value)}
              />
              {questionType === 'formula_based' && (
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Giá trị số chuẩn (tùy chọn)"
                    type="number"
                    step="any"
                    placeholder="Ví dụ: 15.5"
                    value={numericValue}
                    onChange={(e) => setNumericValue(e.target.value)}
                  />
                  <Input
                    label="Sai số cho phép"
                    type="number"
                    step="any"
                    value={tolerance}
                    onChange={(e) => setTolerance(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          {questionType === 'essay' && (
            <div className="space-y-3">
              <Textarea
                label="Thang chấm / Rubric tự luận"
                rows={2}
                placeholder="Nêu yêu cầu lập luận và ý chính..."
                value={essayRubric}
                onChange={(e) => setEssayRubric(e.target.value)}
              />
              <Input
                label="Từ khóa chấm tự động (phân cách bằng |)"
                placeholder="Ví dụ: lập kế hoạch | tổ chức | lãnh đạo | kiểm soát"
                value={essayKeywords}
                onChange={(e) => setEssayKeywords(e.target.value)}
              />
            </div>
          )}

          <Textarea
            label="Giải thích chi tiết"
            rows={3}
            placeholder="Giải thích lý do đúng/sai và liên hệ thực tiễn..."
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
          />

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Input
              label="Điểm kiến thức liên quan (phân cách bằng |)"
              placeholder="Ví dụ: Chuỗi giá trị Porter | Lợi thế cạnh tranh"
              value={knowledgePointsText}
              onChange={(e) => setKnowledgePointsText(e.target.value)}
            />
            <Input
              label="Thẻ phân loại (phân cách bằng dấu phẩy)"
              placeholder="Ví dụ: chương 1, giữa kỳ, quan trọng"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}
