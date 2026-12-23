import { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Circle, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { useSubjects } from '@/hooks/useSubjects';
import { usePlannerEvents, useWorkspaceMutations } from '@/hooks/useWorkspace';
import { formatDateTimeVi, formatRelativeTimeVi } from '@/utils/formatters';
import type { PlannerEvent, PlannerEventType } from '@/types/domain';

const EVENT_TYPE_META: Record<
  PlannerEventType,
  { label: string; variant: 'primary' | 'danger' | 'warning' | 'info' }
> = {
  study: { label: 'Lịch học', variant: 'primary' },
  exam: { label: 'Lịch thi', variant: 'danger' },
  deadline: { label: 'Deadline', variant: 'warning' },
  review: { label: 'Ôn tập', variant: 'info' },
};

function toLocalDatetime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function PlannerPage() {
  const { showToast } = useToast();
  const { data: events = [], isLoading, isError, refetch } = usePlannerEvents();
  const { data: subjects = [] } = useSubjects();
  const { createEvent, editEvent, removeEvent } = useWorkspaceMutations();

  const [typeFilter, setTypeFilter] = useState<PlannerEventType | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PlannerEvent | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PlannerEvent | null>(null);

  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<PlannerEventType>('study');
  const [subjectId, setSubjectId] = useState('');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [description, setDescription] = useState('');

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const filteredEvents = useMemo(() => {
    if (typeFilter === 'all') return events;
    return events.filter((e) => e.event_type === typeFilter);
  }, [events, typeFilter]);

  const openModal = (event?: PlannerEvent) => {
    if (event) {
      setEditing(event);
      setTitle(event.title);
      setEventType(event.event_type);
      setSubjectId(event.subject_id ?? '');
      setStartAt(toLocalDatetime(event.start_at));
      setEndAt(toLocalDatetime(event.end_at));
      setDescription(event.description ?? '');
    } else {
      setEditing(null);
      setTitle('');
      setEventType('study');
      setSubjectId('');
      setStartAt(toLocalDatetime(new Date(Date.now() + 3600_000).toISOString()));
      setEndAt('');
      setDescription('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startAt) {
      showToast({ title: 'Vui lòng nhập tiêu đề và thời gian bắt đầu', variant: 'warning' });
      return;
    }

    const payload = {
      title: title.trim(),
      event_type: eventType,
      subject_id: subjectId || null,
      start_at: new Date(startAt).toISOString(),
      end_at: endAt ? new Date(endAt).toISOString() : null,
      description: description.trim() || null,
    };

    try {
      if (editing) {
        await editEvent.mutateAsync({ id: editing.id, payload });
        showToast({ title: 'Đã cập nhật lịch trình', variant: 'success' });
      } else {
        await createEvent.mutateAsync(payload);
        showToast({ title: 'Đã thêm sự kiện mới vào kế hoạch', variant: 'success' });
      }
      setModalOpen(false);
    } catch (err) {
      showToast({
        title: 'Không thể lưu lịch học tập',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  const toggleCompleted = async (ev: PlannerEvent) => {
    await editEvent.mutateAsync({
      id: ev.id,
      payload: { is_completed: !ev.is_completed },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Kế hoạch học tập & Lịch thi
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Quản lý lịch ôn tập, mốc thi TP1/TP2/TP3/Cuối kỳ và các deadline môn học.
          </p>
        </div>

        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => openModal()}>
          Thêm sự kiện
        </Button>
      </div>

      <Card className="flex flex-wrap items-center gap-2">
        {(['all', 'study', 'exam', 'deadline', 'review'] as const).map((type) => (
          <Button
            key={type}
            size="sm"
            variant={typeFilter === type ? 'primary' : 'outline'}
            onClick={() => setTypeFilter(type)}
          >
            {type === 'all' ? 'Tất cả' : EVENT_TYPE_META[type].label}
          </Button>
        ))}
      </Card>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          title="Chưa có lịch trình nào"
          description="Thêm lịch học, ngày thi hoặc deadline để chủ động sắp xếp thời gian."
          action={
            <Button size="sm" onClick={() => openModal()}>
              Tạo sự kiện đầu tiên
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredEvents.map((ev) => {
            const meta = EVENT_TYPE_META[ev.event_type];
            const subject = ev.subject_id ? subjectMap.get(ev.subject_id) : null;
            return (
              <Card key={ev.id} className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => void toggleCompleted(ev)}
                    className="mt-0.5 text-[var(--color-primary)]"
                    aria-label={ev.is_completed ? 'Đánh dấu chưa xong' : 'Đánh dấu hoàn thành'}
                  >
                    {ev.is_completed ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <Circle className="h-5 w-5 text-[var(--text-secondary)]" />
                    )}
                  </button>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      {subject && (
                        <Badge variant="neutral">
                          {subject.code} — {subject.name}
                        </Badge>
                      )}
                      <span className="text-xs text-[var(--text-secondary)]">
                        {formatRelativeTimeVi(ev.start_at)}
                      </span>
                    </div>
                    <h3
                      className={`text-base font-semibold ${
                        ev.is_completed
                          ? 'line-through text-[var(--text-secondary)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {ev.title}
                    </h3>
                    <p className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>
                        {formatDateTimeVi(ev.start_at)}
                        {ev.end_at ? ` — ${formatDateTimeVi(ev.end_at)}` : ''}
                      </span>
                    </p>
                    {ev.description && (
                      <p className="text-xs text-[var(--text-secondary)]">{ev.description}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openModal(ev)}
                    aria-label="Sửa sự kiện"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDeleteTarget(ev)}
                    aria-label="Xóa sự kiện"
                  >
                    <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="md"
        title={editing ? 'Chỉnh sửa sự kiện' : 'Thêm sự kiện học tập'}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button
              type="submit"
              form="planner-event-form"
              loading={createEvent.isPending || editEvent.isPending}
            >
              Lưu sự kiện
            </Button>
          </>
        }
      >
        <form id="planner-event-form" onSubmit={(e) => void handleSave(e)} className="space-y-3">
          <Input
            label="Tiêu đề"
            placeholder="Ví dụ: Ôn tập Chương 4-6 Kinh tế vi mô"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Loại sự kiện"
              value={eventType}
              onChange={(e) => setEventType(e.target.value as PlannerEventType)}
              options={[
                { value: 'study', label: 'Lịch học' },
                { value: 'exam', label: 'Lịch thi' },
                { value: 'deadline', label: 'Deadline' },
                { value: 'review', label: 'Ôn tập' },
              ]}
            />
            <Select
              label="Môn học (tùy chọn)"
              value={subjectId}
              placeholder="Chung"
              onChange={(e) => setSubjectId(e.target.value)}
              options={subjects.map((s) => ({
                value: s.id,
                label: `${s.code} — ${s.name}`,
              }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Bắt đầu"
              type="datetime-local"
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
              required
            />
            <Input
              label="Kết thúc (tùy chọn)"
              type="datetime-local"
              value={endAt}
              onChange={(e) => setEndAt(e.target.value)}
            />
          </div>
          <Textarea
            label="Ghi chú"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await removeEvent.mutateAsync(deleteTarget.id);
          showToast({ title: 'Đã xóa sự kiện', variant: 'success' });
          setDeleteTarget(null);
        }}
        title={`Xóa "${deleteTarget?.title}"?`}
        confirmLabel="Xóa"
        loading={removeEvent.isPending}
      />
    </div>
  );
}
