import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Plus, Star, Trash2 } from 'lucide-react';
import {
  Button,
  Input,
  MathRenderer,
  Modal,
  Select,
  Textarea,
} from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import {
  useChapters,
  useNoteMutations,
  useSignedUrls,
  useSubjects,
} from '@/hooks';
import type { PersonalNote } from '@/types/domain';

export interface NoteEditorModalProps {
  open: boolean;
  onClose: () => void;
  note?: PersonalNote | null;
  defaultSubjectId?: string;
  defaultChapterId?: string;
}

function parseFormulas(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(String).filter(Boolean);
}

export function NoteEditorModal({
  open,
  onClose,
  note,
  defaultSubjectId = '',
  defaultChapterId = '',
}: NoteEditorModalProps) {
  const { showToast } = useToast();
  const noteMut = useNoteMutations();
  const { data: subjects = [] } = useSubjects();

  const [subjectId, setSubjectId] = useState(defaultSubjectId);
  const [chapterId, setChapterId] = useState(defaultChapterId);
  const [title, setTitle] = useState('');
  const [contentMarkdown, setContentMarkdown] = useState('');
  const [formulas, setFormulas] = useState<string[]>([]);
  const [newFormula, setNewFormula] = useState('');
  const [attachmentPaths, setAttachmentPaths] = useState<string[]>([]);
  const [isImportant, setIsImportant] = useState(false);
  const [isWrongQuestionNote, setIsWrongQuestionNote] = useState(false);

  const { data: chapters = [] } = useChapters(subjectId || undefined);
  const { data: signedAttachments = {} } = useSignedUrls('study-materials', attachmentPaths);

  useEffect(() => {
    if (!open) return;
    if (note) {
      setSubjectId(note.subject_id ?? '');
      setChapterId(note.chapter_id ?? '');
      setTitle(note.title);
      setContentMarkdown(note.content_markdown);
      setFormulas(parseFormulas(note.formulas));
      setAttachmentPaths(note.attachment_paths ?? []);
      setIsImportant(note.is_important);
      setIsWrongQuestionNote(note.is_wrong_question_note);
    } else {
      setSubjectId(defaultSubjectId);
      setChapterId(defaultChapterId);
      setTitle('');
      setContentMarkdown('');
      setFormulas([]);
      setAttachmentPaths([]);
      setIsImportant(false);
      setIsWrongQuestionNote(false);
    }
    setNewFormula('');
  }, [defaultChapterId, defaultSubjectId, note, open]);

  const handleUploadImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const uploadedPath = await noteMut.uploadAttachment.mutateAsync(file);
      setAttachmentPaths((prev) => [...prev, uploadedPath]);
      showToast({ title: 'Đã đính kèm hình ảnh vào ghi chú', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Không thể tải ảnh lên',
        description: err instanceof Error ? err.message : 'Vui lòng chọn ảnh PNG/JPG tối đa 5 MB.',
        variant: 'error',
      });
    }
  };

  const handleAddFormula = () => {
    const trimmed = newFormula.trim();
    if (!trimmed) return;
    setFormulas((prev) => [...prev, trimmed]);
    setNewFormula('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast({ title: 'Vui lòng nhập tiêu đề ghi chú', variant: 'warning' });
      return;
    }

    try {
      const payload = {
        subject_id: subjectId || null,
        chapter_id: chapterId || null,
        title: title.trim(),
        content_markdown: contentMarkdown,
        formulas,
        attachment_paths: attachmentPaths,
        is_important: isImportant,
        is_wrong_question_note: isWrongQuestionNote,
      };

      if (note) {
        await noteMut.update.mutateAsync({ id: note.id, payload });
        showToast({ title: 'Đã cập nhật ghi chú', variant: 'success' });
      } else {
        await noteMut.create.mutateAsync(payload);
        showToast({ title: 'Đã tạo ghi chú mới', variant: 'success' });
      }
      onClose();
    } catch (err) {
      showToast({
        title: 'Không thể lưu ghi chú',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={note ? 'Chỉnh sửa ghi chú cá nhân' : 'Tạo ghi chú mới'}
      description="Hỗ trợ Markdown, công thức LaTeX và đính kèm hình ảnh học tập."
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <Input
          label="Tiêu đề ghi chú"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          placeholder="Ví dụ: Tổng hợp công thức đòn bẩy tài chính DFL"
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Gắn môn học (tùy chọn)"
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setChapterId('');
            }}
            options={[
              { value: '', label: 'Không gắn môn học' },
              ...subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` })),
            ]}
          />
          <Select
            label="Gắn chương (tùy chọn)"
            value={chapterId}
            disabled={!subjectId}
            onChange={(e) => setChapterId(e.target.value)}
            options={[
              { value: '', label: 'Không gắn chương' },
              ...chapters.map((c) => ({
                value: c.id,
                label: `Chương ${c.chapter_number}: ${c.title}`,
              })),
            ]}
          />
        </div>

        <Textarea
          label="Nội dung ghi chú (Markdown)"
          value={contentMarkdown}
          onChange={(e) => setContentMarkdown(e.target.value)}
          rows={6}
          placeholder="Viết tóm tắt kiến thức, lưu ý khi làm bài thi..."
        />

        {/* LaTeX Formulas */}
        <div className="space-y-2 rounded-xl border border-[var(--border-default)] p-3.5">
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            Công thức LaTeX đính kèm
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={newFormula}
              onChange={(e) => setNewFormula(e.target.value)}
              placeholder="Ví dụ: NPV = \\sum_{t=0}^n \\frac{CF_t}{(1+r)^t}"
              className="saltmoor-input h-9 flex-1 px-3 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={handleAddFormula}
            >
              Chèn
            </Button>
          </div>
          {newFormula.trim() && (
            <div className="rounded-lg bg-[var(--bg-muted)]/50 p-2">
              <MathRenderer formula={newFormula} displayMode />
            </div>
          )}
          {formulas.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {formulas.map((f, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)]/30 px-3 py-1.5"
                >
                  <MathRenderer formula={f} />
                  <button
                    type="button"
                    aria-label="Xóa công thức"
                    onClick={() => setFormulas((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[var(--text-secondary)] hover:text-[var(--color-danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Image Attachment */}
        <div className="space-y-2 rounded-xl border border-[var(--border-default)] p-3.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Hình ảnh đính kèm (PNG/JPG tối đa 5 MB)
            </p>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]">
              <ImagePlus className="h-3.5 w-3.5 text-[var(--color-primary)]" />
              <span>{noteMut.uploadAttachment.isPending ? 'Đang tải...' : 'Chọn ảnh'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                disabled={noteMut.uploadAttachment.isPending}
                onChange={(e) => void handleUploadImage(e)}
              />
            </label>
          </div>
          {attachmentPaths.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 pt-1">
              {attachmentPaths.map((path) => (
                <div
                  key={path}
                  className="relative overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)]"
                >
                  {signedAttachments[path] ? (
                    <img
                      src={signedAttachments[path]}
                      alt="Tệp đính kèm"
                      className="h-24 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-24 items-center justify-center text-[11px] text-[var(--text-secondary)]">
                      Đang tải ảnh...
                    </div>
                  )}
                  <button
                    type="button"
                    aria-label="Gỡ ảnh"
                    onClick={() =>
                      setAttachmentPaths((prev) => prev.filter((item) => item !== path))
                    }
                    className="absolute right-1 top-1 rounded bg-black/60 p-1 text-white hover:bg-black/80"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Flags */}
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isImportant}
              onChange={(e) => setIsImportant(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-primary)]"
            />
            <span className="inline-flex items-center gap-1 text-[var(--text-primary)]">
              <Star className="h-3.5 w-3.5 text-amber-500" />
              Đánh dấu quan trọng
            </span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isWrongQuestionNote}
              onChange={(e) => setIsWrongQuestionNote(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-primary)]"
            />
            <span className="text-[var(--text-primary)]">Ghi chú câu hỏi từng làm sai</span>
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="submit"
            loading={noteMut.create.isPending || noteMut.update.isPending}
          >
            {note ? 'Lưu thay đổi' : 'Tạo ghi chú'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
