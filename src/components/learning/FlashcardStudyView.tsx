import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import { Badge, Button, Card, EmptyState, MathRenderer } from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { useFlashcardMutations } from '@/hooks';
import type { FlashcardWithReview } from '@/services/flashcardService';

export interface FlashcardStudyViewProps {
  cards: FlashcardWithReview[];
  onExitStudy?: () => void;
}

const SM2_RATINGS = [
  { quality: 0, label: 'Quên', hint: 'Ôn ngay', variant: 'danger' as const, extraClass: '' },
  { quality: 1, label: 'Rất khó', hint: '1 ngày', variant: 'danger' as const, extraClass: '' },
  {
    quality: 2,
    label: 'Khó',
    hint: '1 ngày',
    variant: 'outline' as const,
    extraClass: 'border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-700 dark:text-amber-300',
  },
  { quality: 3, label: 'Nhớ tạm', hint: 'Ngắn hạn', variant: 'outline' as const, extraClass: '' },
  { quality: 4, label: 'Tốt', hint: 'Đúng hạn', variant: 'secondary' as const, extraClass: '' },
  { quality: 5, label: 'Rất tốt', hint: 'Dài hạn', variant: 'primary' as const, extraClass: '' },
];

export function FlashcardStudyView({ cards, onExitStudy }: FlashcardStudyViewProps) {
  const { showToast } = useToast();
  const { review } = useFlashcardMutations();

  const [onlyWrong, setOnlyWrong] = useState(false);
  const [shuffled, setShuffled] = useState(false);
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);

  const filteredCards = useMemo(() => {
    return onlyWrong ? cards.filter((c) => Boolean(c.review?.was_wrong_last)) : cards;
  }, [cards, onlyWrong]);

  const cardIdsKey = useMemo(
    () => filteredCards.map((c) => c.id).join(','),
    [filteredCards]
  );
  const filteredCardsRef = useRef(filteredCards);
  filteredCardsRef.current = filteredCards;

  useEffect(() => {
    const ids = filteredCardsRef.current.map((c) => c.id);
    if (shuffled) {
      for (let i = ids.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
    }
    setOrderIds(ids);
    setCurrentIndex(0);
    setFlipped(false);
    setShowHint(false);
  }, [cardIdsKey, shuffled, onlyWrong]);

  const orderedCards = useMemo(() => {
    const map = new Map(filteredCards.map((c) => [c.id, c]));
    return orderIds
      .map((id) => map.get(id))
      .filter((c): c is FlashcardWithReview => Boolean(c));
  }, [filteredCards, orderIds]);

  const currentCard = orderedCards[currentIndex] ?? null;

  const handleRate = async (quality: number) => {
    if (!currentCard || review.isPending) return;
    try {
      await review.mutateAsync({
        flashcardId: currentCard.id,
        quality,
        existingReview: currentCard.review,
      });
      setCompletedCount((prev) => prev + 1);
      setFlipped(false);
      setShowHint(false);
      if (currentIndex + 1 < orderedCards.length) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        setCurrentIndex(orderedCards.length);
      }
    } catch (err) {
      showToast({
        title: 'Không thể lưu đánh giá',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      });
    }
  };

  if (orderedCards.length === 0) {
    return (
      <EmptyState
        title={onlyWrong ? 'Không có thẻ nào từng trả lời sai' : 'Không có thẻ để ôn tập'}
        description={
          onlyWrong
            ? 'Tuyệt vời! Bạn chưa đánh dấu sai thẻ nào trong bộ lọc hiện tại.'
            : 'Hãy chọn môn học khác hoặc thêm thẻ ghi nhớ mới.'
        }
        action={
          <div className="flex gap-2">
            {onlyWrong && (
              <Button variant="outline" onClick={() => setOnlyWrong(false)}>
                Xem tất cả thẻ
              </Button>
            )}
            {onExitStudy && <Button onClick={onExitStudy}>Quay lại danh sách</Button>}
          </div>
        }
      />
    );
  }

  if (!currentCard) {
    return (
      <Card className="py-12 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary-light)] text-[var(--color-primary)]">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h3 className="text-lg font-bold text-[var(--text-primary)]">
          Hoàn thành phiên ôn tập Flashcard!
        </h3>
        <p className="text-sm text-[var(--text-secondary)]">
          Bạn đã ôn tập {completedCount} thẻ. Thuật toán SM-2 đã tự động lập lịch ôn lại tối ưu cho từng thẻ.
        </p>
        <div className="flex justify-center gap-2">
          <Button
            variant="outline"
            leftIcon={<RotateCcw className="h-4 w-4" />}
            onClick={() => {
              setCurrentIndex(0);
              setCompletedCount(0);
              setFlipped(false);
            }}
          >
            Học lại lượt nữa
          </Button>
          {onExitStudy && <Button onClick={onExitStudy}>Hoàn tất</Button>}
        </div>
      </Card>
    );
  }

  const progressPct = Math.round(((currentIndex + 1) / orderedCards.length) * 100);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="primary">
            Thẻ {currentIndex + 1} / {orderedCards.length}
          </Badge>
          {currentCard.review?.was_wrong_last && (
            <Badge variant="warning">
              <AlertCircle className="h-3 w-3" /> Cần ôn lại
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={shuffled ? 'secondary' : 'outline'}
            leftIcon={<Shuffle className="h-3.5 w-3.5" />}
            onClick={() => setShuffled((prev) => !prev)}
          >
            Trộn thẻ
          </Button>
          <Button
            size="sm"
            variant={onlyWrong ? 'secondary' : 'outline'}
            onClick={() => setOnlyWrong((prev) => !prev)}
          >
            Chỉ thẻ sai
          </Button>
          {onExitStudy && (
            <Button size="sm" variant="ghost" onClick={onExitStudy}>
              Thoát
            </Button>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
        <div
          className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Flip Card */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setFlipped((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            setFlipped((prev) => !prev);
          }
        }}
        className="saltmoor-card min-h-[260px] cursor-pointer p-6 sm:p-8 flex flex-col justify-between transition-colors hover:border-[var(--color-primary)]"
      >
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>{flipped ? 'Mặt sau (Đáp án)' : 'Mặt trước (Câu hỏi / Thuật ngữ)'}</span>
          <span>Nhấn để lật thẻ</span>
        </div>

        <div className="my-6 text-center space-y-3">
          <p className="text-lg sm:text-xl font-semibold text-[var(--text-primary)] whitespace-pre-wrap">
            {flipped ? currentCard.back_text : currentCard.front_text}
          </p>

          {flipped && currentCard.formula_latex && (
            <div className="pt-2">
              <MathRenderer formula={currentCard.formula_latex} displayMode />
            </div>
          )}

          {!flipped && currentCard.hint && (
            <div>
              {showHint ? (
                <p className="text-xs text-[var(--color-primary)]">
                  Gợi ý: {currentCard.hint}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowHint(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--color-primary)]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Xem gợi ý
                </button>
              )}
            </div>
          )}
        </div>

        <div className="text-center text-xs text-[var(--text-secondary)]">
          {currentCard.review
            ? `Lần lặp: ${currentCard.review.repetitions} • Khoảng cách: ${currentCard.review.interval_days} ngày`
            : 'Thẻ mới — Chưa có lịch sử ôn tập'}
        </div>
      </div>

      {/* SM-2 Rating Controls */}
      {!flipped ? (
        <div className="flex justify-center">
          <Button onClick={() => setFlipped(true)} size="lg">
            Lật xem đáp án
          </Button>
        </div>
      ) : (
        <Card padding="sm" className="space-y-2.5">
          <p className="text-center text-xs font-medium text-[var(--text-secondary)]">
            Đánh giá mức độ ghi nhớ (Spaced Repetition SM-2):
          </p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {SM2_RATINGS.map((r) => (
              <Button
                key={r.quality}
                size="sm"
                variant={r.variant}
                disabled={review.isPending}
                onClick={() => void handleRate(r.quality)}
                className={`flex-col h-auto py-2 gap-0.5 ${r.extraClass}`}
              >
                <span className="font-semibold">
                  {r.quality} • {r.label}
                </span>
                <span className="text-[10px] opacity-80">{r.hint}</span>
              </Button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
