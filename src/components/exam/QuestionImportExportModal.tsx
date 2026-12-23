import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { Badge, Button, Modal, Select } from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { useQuestionMutations, useQuestions } from '@/hooks/useQuestions';
import { useChapters, useSubjects } from '@/hooks/useSubjects';
import {
  exportQuestionsToCsv,
  exportQuestionsToJson,
  exportQuestionsToXlsxBuffer,
  parseQuestionsFromFile,
  triggerBlobDownload,
  type ExportableQuestionItem,
  type QuestionImportParseResult,
} from '@/services/questionImportExport';
import { fetchExportableQuestions } from '@/services/questionService';
import type { CorrectAnswerPayload, Question, QuestionOption } from '@/types/domain';

export interface QuestionImportExportModalProps {
  open: boolean;
  onClose: () => void;
  defaultSubjectId?: string;
  exportSourceQuestions?: Question[];
}

export function QuestionImportExportModal({
  open,
  onClose,
  defaultSubjectId,
  exportSourceQuestions = [],
}: QuestionImportExportModalProps) {
  const { showToast } = useToast();
  const { data: subjects = [] } = useSubjects();
  const [subjectId, setSubjectId] = useState(defaultSubjectId || subjects[0]?.id || '');
  const effectiveSubjectId = subjectId || defaultSubjectId || subjects[0]?.id || '';

  const { data: chapters = [] } = useChapters(effectiveSubjectId || undefined);
  const { data: existingPool } = useQuestions({
    subjectId: effectiveSubjectId || undefined,
    status: 'all',
    page: 1,
    pageSize: 100,
  });
  const { create } = useQuestionMutations();

  const [parseResult, setParseResult] = useState<QuestionImportParseResult | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    try {
      const existing = (existingPool?.items ?? []).map((q) => ({
        id: q.id,
        stem: q.stem,
        options: Array.isArray(q.options) ? (q.options as unknown as QuestionOption[]) : [],
        content_hash: q.content_hash,
      }));
      const result = await parseQuestionsFromFile(file, existing);
      setParseResult(result);
    } catch (err) {
      showToast({
        title: 'Lỗi đọc tệp nhập câu hỏi',
        description: err instanceof Error ? err.message : 'Định dạng tệp không hợp lệ.',
        variant: 'error',
      });
    }
  };

  const handleImport = async () => {
    if (!effectiveSubjectId || !parseResult || parseResult.items.length === 0) return;

    const duplicateRowSet = new Set(parseResult.duplicates.map((d) => d.rowIndex));
    const chapterByNumber = new Map<number, string>();
    for (const ch of chapters) {
      chapterByNumber.set(ch.chapter_number, ch.id);
    }

    const candidates = parseResult.items.filter((item, idx) =>
      skipDuplicates ? !duplicateRowSet.has(item.sourceRowIndex ?? idx + 1) : true
    );

    if (candidates.length === 0) {
      showToast({
        title: 'Không có câu hỏi nào để nhập',
        description: 'Tất cả dòng hợp lệ đều bị gắn cờ trùng lặp.',
        variant: 'warning',
      });
      return;
    }

    setImporting(true);
    let successCount = 0;
    let failCount = 0;

    try {
      for (const item of candidates) {
        try {
          await create.mutateAsync({
            subjectId: effectiveSubjectId,
            chapterId: item.chapter_number
              ? (chapterByNumber.get(item.chapter_number) ?? null)
              : null,
            questionType: item.question_type,
            difficulty: item.difficulty,
            status: item.status,
            stem: item.stem,
            options: item.options,
            mediaPath: item.media_path ?? null,
            formulaLatex: item.formula_latex ?? null,
            caseContext: item.case_context ?? null,
            tags: item.tags,
            correctAnswer: item.correct_answer as unknown as CorrectAnswerPayload,
            explanation: item.explanation,
            knowledgePoints: item.knowledge_points,
          });
          successCount += 1;
        } catch {
          failCount += 1;
        }
      }

      showToast({
        title: `Đã nhập ${successCount} câu hỏi`,
        description: failCount > 0 ? `${failCount} câu không thể lưu.` : undefined,
        variant: failCount > 0 ? 'warning' : 'success',
      });
      if (successCount > 0) {
        setParseResult(null);
        onClose();
      }
    } finally {
      setImporting(false);
    }
  };

  const buildExportItems = async (): Promise<ExportableQuestionItem[]> => {
    const fallbackSource =
      exportSourceQuestions.length > 0 ? exportSourceQuestions : (existingPool?.items ?? []);

    const fetched = await fetchExportableQuestions(
      exportSourceQuestions.length > 0
        ? { questionIds: exportSourceQuestions.map((q) => q.id) }
        : { subjectId: effectiveSubjectId || undefined, status: 'all' }
    );

    if (fetched.length > 0) {
      return fetched;
    }

    return fallbackSource.map((q) => ({
      question_type: q.question_type,
      difficulty: q.difficulty,
      status: q.status,
      stem: q.stem,
      options: Array.isArray(q.options) ? (q.options as unknown as QuestionOption[]) : [],
      correct_answer: { value: 'A' },
      tags: q.tags ?? [],
      formula_latex: q.formula_latex,
      case_context: q.case_context,
      media_path: q.media_path,
    }));
  };

  const handleExport = async (format: 'json' | 'csv' | 'xlsx') => {
    setExporting(true);
    try {
      const items = await buildExportItems();
      if (items.length === 0) {
        showToast({ title: 'Không có câu hỏi để xuất', variant: 'warning' });
        return;
      }

      const stamp = new Date().toISOString().slice(0, 10);
      if (format === 'json') {
        triggerBlobDownload(
          exportQuestionsToJson(items),
          `econ-study-questions-${stamp}.json`,
          'application/json;charset=utf-8'
        );
      } else if (format === 'csv') {
        triggerBlobDownload(
          `\uFEFF${exportQuestionsToCsv(items)}`,
          `econ-study-questions-${stamp}.csv`,
          'text/csv;charset=utf-8'
        );
      } else {
        const buf = exportQuestionsToXlsxBuffer(items);
        triggerBlobDownload(
          buf as unknown as BlobPart,
          `econ-study-questions-${stamp}.xlsx`,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
      }
      showToast({
        title: `Đã xuất ${items.length} câu hỏi (${format.toUpperCase()})`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Không thể xuất câu hỏi',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Nhập / Xuất ngân hàng câu hỏi (CSV, JSON, Excel)"
      description="Hỗ trợ kiểm tra định dạng, phát hiện trùng lặp tự động và xuất danh sách câu hỏi."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={importing}>
            Đóng
          </Button>
          {parseResult && parseResult.items.length > 0 && (
            <Button onClick={() => void handleImport()} loading={importing}>
              Nhập {parseResult.items.length} câu hỏi
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        <Select
          label="Môn học đích khi nhập câu hỏi"
          value={effectiveSubjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          options={subjects.map((s) => ({
            value: s.id,
            label: `${s.code} — ${s.name}`,
          }))}
        />

        {/* Import Section */}
        <div className="rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-muted)]/30 p-5 text-center space-y-3">
          <FileSpreadsheet className="mx-auto h-9 w-9 text-[var(--color-primary)]" />
          <div>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Chọn tệp .CSV, .JSON hoặc .XLSX để nhập câu hỏi
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Các cột hỗ trợ: question_type, difficulty, chapter_number, stem, options (hoặc option_a..option_d), correct_answer, explanation, tags
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)]">
            <Upload className="h-4 w-4" />
            <span>Chọn tệp tải lên</span>
            <input
              type="file"
              accept=".csv,.json,.xlsx"
              className="hidden"
              onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>

        {/* Parse Preview */}
        {parseResult && (
          <div className="space-y-3 rounded-xl border border-[var(--border-default)] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">
                <CheckCircle2 className="h-3.5 w-3.5" /> Hợp lệ: {parseResult.items.length}
              </Badge>
              <Badge variant={parseResult.errors.length > 0 ? 'danger' : 'neutral'}>
                Lỗi: {parseResult.errors.length}
              </Badge>
              <Badge variant={parseResult.duplicates.length > 0 ? 'warning' : 'neutral'}>
                Nghi trùng lặp: {parseResult.duplicates.length}
              </Badge>
            </div>

            {parseResult.duplicates.length > 0 && (
              <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="accent-[var(--color-primary)]"
                />
                <span>Bỏ qua các câu hỏi nghi trùng lặp khi nhập</span>
              </label>
            )}

            {parseResult.errors.length > 0 && (
              <div className="max-h-28 overflow-y-auto rounded-lg bg-red-50 p-2.5 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300 space-y-1">
                {parseResult.errors.map((err, i) => (
                  <p key={i}>
                    Dòng {err.rowIndex}: {err.message}
                  </p>
                ))}
              </div>
            )}

            {parseResult.duplicates.length > 0 && (
              <div className="max-h-28 overflow-y-auto rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 space-y-1">
                {parseResult.duplicates.map((dup) => (
                  <p key={dup.rowIndex} className="flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      Dòng {dup.rowIndex}: {dup.stem}
                    </span>
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Export Section */}
        <div className="rounded-xl border border-[var(--border-default)] p-4 space-y-3">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            Xuất câu hỏi ra tệp
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Download className="h-4 w-4" />}
              loading={exporting}
              onClick={() => void handleExport('xlsx')}
            >
              Xuất Excel (.XLSX)
            </Button>
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Download className="h-4 w-4" />}
              loading={exporting}
              onClick={() => void handleExport('csv')}
            >
              Xuất CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Download className="h-4 w-4" />}
              loading={exporting}
              onClick={() => void handleExport('json')}
            >
              Xuất JSON
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
