import { isSupabaseConfigured, supabase } from './supabase';
import { calculateSm2Review } from '@/utils/sm2';
import type {
  Flashcard,
  FlashcardReview,
  TableInsert,
  TableUpdate,
} from '@/types/domain';

function requireConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase chưa được cấu hình biến môi trường.');
  }
}

export type FlashcardDeckFilter = 'all' | 'due' | 'wrong' | 'personal' | 'public';

export interface FlashcardFilters {
  subjectId?: string;
  chapterId?: string;
  deck?: FlashcardDeckFilter;
  search?: string;
}

export interface FlashcardWithReview extends Flashcard {
  review: FlashcardReview | null;
  isDue: boolean;
}

export async function listFlashcardsWithReviews(
  userId: string | undefined,
  filters: FlashcardFilters = {}
): Promise<FlashcardWithReview[]> {
  if (!isSupabaseConfigured) return [];

  let cardQuery = supabase
    .from('flashcards')
    .select('*')
    .order('created_at', { ascending: false });

  if (filters.subjectId) {
    cardQuery = cardQuery.eq('subject_id', filters.subjectId);
  }
  if (filters.chapterId) {
    cardQuery = cardQuery.eq('chapter_id', filters.chapterId);
  }
  if (filters.deck === 'personal' && userId) {
    cardQuery = cardQuery.eq('user_id', userId);
  } else if (filters.deck === 'public') {
    cardQuery = cardQuery.eq('is_public', true);
  }
  if (filters.search?.trim()) {
    const q = filters.search.trim();
    cardQuery = cardQuery.or(`front_text.ilike.%${q}%,back_text.ilike.%${q}%`);
  }

  const { data: cards, error: cardsErr } = await cardQuery;
  if (cardsErr) throw new Error(cardsErr.message);

  const reviewMap = new Map<string, FlashcardReview>();
  if (userId && (cards?.length ?? 0) > 0) {
    const { data: reviews, error: revErr } = await supabase
      .from('flashcard_reviews')
      .select('*')
      .eq('user_id', userId);

    if (revErr) throw new Error(revErr.message);
    for (const r of reviews ?? []) {
      reviewMap.set(r.flashcard_id, r);
    }
  }

  const nowMs = Date.now();
  const combined: FlashcardWithReview[] = (cards ?? []).map((card) => {
    const review = reviewMap.get(card.id) ?? null;
    const isDue = !review || new Date(review.next_review_at).getTime() <= nowMs;
    return {
      ...card,
      review,
      isDue,
    };
  });

  if (filters.deck === 'due') {
    return combined.filter((item) => item.isDue);
  }
  if (filters.deck === 'wrong') {
    return combined.filter((item) => Boolean(item.review?.was_wrong_last));
  }

  return combined;
}

export async function createFlashcard(payload: TableInsert<'flashcards'>): Promise<Flashcard> {
  requireConfigured();
  const { data, error } = await supabase
    .from('flashcards')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo thẻ ghi nhớ mới.');
  }
  return data;
}

export async function createFlashcardsBatch(
  items: TableInsert<'flashcards'>[]
): Promise<Flashcard[]> {
  requireConfigured();
  if (items.length === 0) return [];
  const { data, error } = await supabase
    .from('flashcards')
    .insert(items)
    .select('*');

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function updateFlashcard(
  flashcardId: string,
  payload: TableUpdate<'flashcards'>
): Promise<Flashcard> {
  requireConfigured();
  const { data, error } = await supabase
    .from('flashcards')
    .update(payload)
    .eq('id', flashcardId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật thẻ ghi nhớ.');
  }
  return data;
}

export async function deleteFlashcard(flashcardId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('flashcards').delete().eq('id', flashcardId);
  if (error) throw new Error(error.message);
}

export async function submitFlashcardReview(params: {
  userId: string;
  flashcardId: string;
  quality: number;
  existingReview?: FlashcardReview | null;
}): Promise<FlashcardReview> {
  requireConfigured();

  let current = params.existingReview;
  if (current === undefined) {
    const { data } = await supabase
      .from('flashcard_reviews')
      .select('*')
      .eq('user_id', params.userId)
      .eq('flashcard_id', params.flashcardId)
      .maybeSingle();
    current = data ?? null;
  }

  const sm2 = calculateSm2Review(
    {
      easeFactor: Number(current?.ease_factor ?? 2.5),
      intervalDays: current?.interval_days ?? 0,
      repetitions: current?.repetitions ?? 0,
    },
    params.quality
  );

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('flashcard_reviews')
    .upsert(
      {
        user_id: params.userId,
        flashcard_id: params.flashcardId,
        ease_factor: sm2.easeFactor,
        interval_days: sm2.intervalDays,
        repetitions: sm2.repetitions,
        last_rating: Math.max(0, Math.min(5, Math.round(params.quality))),
        was_wrong_last: sm2.wasWrongLast,
        next_review_at: sm2.nextReviewAt,
        reviewed_at: nowIso,
      },
      { onConflict: 'user_id,flashcard_id' }
    )
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể lưu kết quả ôn tập thẻ.');
  }

  return data;
}
