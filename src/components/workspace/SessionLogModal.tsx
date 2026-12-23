import { useState } from 'react';
import { Button, Modal, Textarea } from '@/components/ui';
import { useTimer } from '@/contexts/TimerContext';
import { formatDurationSeconds } from '@/utils/formatters';

export interface SessionLogModalProps {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export function SessionLogModal({ open, onClose, onSaved }: SessionLogModalProps) {
  const { timerState, elapsedMs, goalText, completeAndSaveSession } = useTimer();
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const effectiveSeconds = Math.round(
    (timerState.mode === 'stopwatch'
      ? elapsedMs
      : Math.min(elapsedMs, timerState.targetMs)) / 1000
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      const ok = await completeAndSaveSession(note);
      if (ok) {
        setNote('');
        onSaved?.();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Lưu phiên học tập vào Supabase"
      description="Ghi nhận thời lượng thực tế, cập nhật chuỗi ngày học tập (streak) và nhật ký ôn tập."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Hủy bỏ
          </Button>
          <Button onClick={() => void handleSave()} loading={saving}>
            Lưu phiên học
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-muted)]/40 p-3.5 text-sm space-y-1">
          <p>
            <span className="text-[var(--text-secondary)]">Chế độ: </span>
            <span className="font-medium capitalize text-[var(--text-primary)]">
              {timerState.mode}
            </span>
          </p>
          <p>
            <span className="text-[var(--text-secondary)]">Thời gian ghi nhận: </span>
            <span className="font-semibold text-[var(--color-primary)]">
              {formatDurationSeconds(effectiveSeconds)}
            </span>
          </p>
          {goalText && (
            <p>
              <span className="text-[var(--text-secondary)]">Mục tiêu: </span>
              <span className="text-[var(--text-primary)]">{goalText}</span>
            </p>
          )}
        </div>

        <Textarea
          label="Ghi chú sau phiên học"
          rows={4}
          placeholder="Bạn đã hoàn thành nội dung gì? Những điểm nào cần ôn tập thêm?"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
    </Modal>
  );
}
