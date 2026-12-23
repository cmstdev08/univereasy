import { isSupabaseConfigured, supabase } from './supabase';
import { buildAvatarStoragePath, uploadValidatedFile } from './storageService';
import type {
  AchievementBadge,
  GlobalSearchResultItem,
  NotificationItem,
  PlannerEvent,
  Profile,
  StudyGoal,
  StudySession,
  StudyStreak,
  TableInsert,
  TableUpdate,
  UserBadge,
  UserSettings,
} from '@/types/domain';

function requireConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase chưa được cấu hình biến môi trường.');
  }
}

export interface UserBadgeWithMeta extends UserBadge {
  badge: AchievementBadge | null;
}

export interface StudyAnalyticsSummary {
  totalStudyMinutes: number;
  currentStreak: number;
  longestStreak: number;
  sessionsCount: number;
  examsCompletedCount: number;
  averageScore: number | null;
  passedRate: number | null;
  minutesByDay: Array<{ date: string; minutes: number }>;
  minutesBySubject: Array<{ subjectId: string; minutes: number }>;
  scoresTrend: Array<{ date: string; score: number; title: string }>;
}

// ---- Profile & Settings ----

export async function updateOwnProfile(
  userId: string,
  payload: Pick<TableUpdate<'profiles'>, 'full_name' | 'university' | 'major' | 'student_code' | 'avatar_path'>
): Promise<Profile> {
  requireConfigured();
  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', userId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật hồ sơ cá nhân.');
  }
  return data;
}

export async function uploadUserAvatar(userId: string, file: File): Promise<string> {
  const path = buildAvatarStoragePath(userId, file.name);
  const res = await uploadValidatedFile({
    file,
    category: 'avatar',
    bucket: 'avatars',
    path,
    upsert: true,
  });
  await updateOwnProfile(userId, { avatar_path: res.path });
  return res.path;
}

export async function getUserSettings(userId: string): Promise<UserSettings | null> {
  if (!isSupabaseConfigured || !userId) return null;
  const { data, error } = await supabase
    .from('user_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function upsertUserSettings(
  userId: string,
  payload: TableUpdate<'user_settings'>
): Promise<UserSettings> {
  requireConfigured();
  const { data, error } = await supabase
    .from('user_settings')
    .upsert({ user_id: userId, ...payload }, { onConflict: 'user_id' })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể lưu cài đặt học tập.');
  }
  return data;
}

// ---- Study Sessions ----

export async function listStudySessions(
  userId: string,
  limit = 50
): Promise<StudySession[]> {
  if (!isSupabaseConfigured || !userId) return [];
  const { data, error } = await supabase
    .from('study_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('started_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function logManualStudySession(
  payload: TableInsert<'study_sessions'>
): Promise<StudySession> {
  requireConfigured();
  const { data, error } = await supabase
    .from('study_sessions')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể lưu phiên học.');
  }

  const minutes = Math.max(1, Math.round((payload.duration_seconds ?? 0) / 60));
  await supabase.rpc('update_study_streak', {
    p_user_id: payload.user_id,
    p_minutes: minutes,
  });

  return data;
}

// ---- Study Goals ----

export async function listStudyGoals(userId: string): Promise<StudyGoal[]> {
  if (!isSupabaseConfigured || !userId) return [];
  const { data, error } = await supabase
    .from('study_goals')
    .select('*')
    .eq('user_id', userId)
    .order('is_completed', { ascending: true })
    .order('due_date', { ascending: true, nullsFirst: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createStudyGoal(
  payload: TableInsert<'study_goals'>
): Promise<StudyGoal> {
  requireConfigured();
  const { data, error } = await supabase
    .from('study_goals')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo mục tiêu học tập.');
  }
  return data;
}

export async function updateStudyGoal(
  goalId: string,
  payload: TableUpdate<'study_goals'>
): Promise<StudyGoal> {
  requireConfigured();
  const { data, error } = await supabase
    .from('study_goals')
    .update(payload)
    .eq('id', goalId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật mục tiêu.');
  }
  return data;
}

export async function deleteStudyGoal(goalId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('study_goals').delete().eq('id', goalId);
  if (error) throw new Error(error.message);
}

// ---- Planner Events ----

export async function listPlannerEvents(userId: string): Promise<PlannerEvent[]> {
  if (!isSupabaseConfigured || !userId) return [];
  const { data, error } = await supabase
    .from('planner_events')
    .select('*')
    .eq('user_id', userId)
    .order('start_at', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createPlannerEvent(
  payload: TableInsert<'planner_events'>
): Promise<PlannerEvent> {
  requireConfigured();
  const { data, error } = await supabase
    .from('planner_events')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo lịch học tập.');
  }
  return data;
}

export async function updatePlannerEvent(
  eventId: string,
  payload: TableUpdate<'planner_events'>
): Promise<PlannerEvent> {
  requireConfigured();
  const { data, error } = await supabase
    .from('planner_events')
    .update(payload)
    .eq('id', eventId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật lịch học tập.');
  }
  return data;
}

export async function deletePlannerEvent(eventId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase.from('planner_events').delete().eq('id', eventId);
  if (error) throw new Error(error.message);
}

// ---- Streaks & Badges ----

export async function getStudyStreak(userId: string): Promise<StudyStreak | null> {
  if (!isSupabaseConfigured || !userId) return null;
  const { data, error } = await supabase
    .from('study_streaks')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function listAchievementBadges(): Promise<AchievementBadge[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('achievement_badges')
    .select('*')
    .order('criteria_value', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listUserBadges(userId: string): Promise<UserBadgeWithMeta[]> {
  if (!isSupabaseConfigured || !userId) return [];
  const [{ data: userBadges, error }, allBadges] = await Promise.all([
    supabase
      .from('user_badges')
      .select('*')
      .eq('user_id', userId)
      .order('earned_at', { ascending: false }),
    listAchievementBadges(),
  ]);

  if (error) throw new Error(error.message);

  const badgeMap = new Map<string, AchievementBadge>();
  for (const b of allBadges) {
    badgeMap.set(b.id, b);
  }

  return (userBadges ?? []).map((row) => ({
    ...row,
    badge: badgeMap.get(row.badge_id) ?? null,
  }));
}

// ---- Notifications ----

export async function listNotifications(userId: string, limit = 30): Promise<NotificationItem[]> {
  if (!isSupabaseConfigured || !userId) return [];
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId);
  if (error) throw new Error(error.message);
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  requireConfigured();
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false);
  if (error) throw new Error(error.message);
}

// ---- Global Search ----

export async function globalSearch(
  query: string,
  limit = 20
): Promise<GlobalSearchResultItem[]> {
  const clean = query.trim();
  if (!isSupabaseConfigured || !clean) return [];

  const { data, error } = await supabase.rpc('global_search', {
    p_query: clean,
    p_limit: limit,
  });

  if (error) throw new Error(error.message);

  const rows = Array.isArray(data)
    ? (data as Array<{
        entity_type: GlobalSearchResultItem['type'];
        entity_id: string;
        title: string;
        subtitle?: string;
        path: string;
      }>)
    : [];

  return rows.map((row) => ({
    id: row.entity_id,
    type: row.entity_type,
    title: row.title,
    subtitle: row.subtitle,
    path: row.path,
  }));
}

// ---- Study Analytics Aggregation ----

export async function getStudyAnalyticsSummary(
  userId: string,
  days = 14
): Promise<StudyAnalyticsSummary> {
  if (!isSupabaseConfigured || !userId) {
    return {
      totalStudyMinutes: 0,
      currentStreak: 0,
      longestStreak: 0,
      sessionsCount: 0,
      examsCompletedCount: 0,
      averageScore: null,
      passedRate: null,
      minutesByDay: [],
      minutesBySubject: [],
      scoresTrend: [],
    };
  }

  const sinceIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  const [streakRes, sessionsRes, attemptsRes] = await Promise.all([
    supabase.from('study_streaks').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('study_sessions')
      .select('subject_id, duration_seconds, started_at')
      .eq('user_id', userId)
      .gte('started_at', sinceIso)
      .order('started_at', { ascending: true }),
    supabase
      .from('exam_attempts')
      .select('exam_id, score, passed, graded_at')
      .eq('user_id', userId)
      .eq('status', 'graded')
      .order('graded_at', { ascending: true })
      .limit(30),
  ]);

  const sessions = sessionsRes.data ?? [];
  const attempts = attemptsRes.data ?? [];

  const examTitleMap = new Map<string, string>();
  if (attempts.length > 0) {
    const examIds = Array.from(new Set(attempts.map((a) => a.exam_id)));
    const { data: examsList } = await supabase
      .from('exams')
      .select('id, title')
      .in('id', examIds);
    for (const ex of examsList ?? []) {
      examTitleMap.set(ex.id, ex.title);
    }
  }

  const dayBuckets = new Map<string, number>();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    dayBuckets.set(key, 0);
  }

  const subjectBuckets = new Map<string, number>();
  for (const s of sessions) {
    const mins = Math.round((s.duration_seconds ?? 0) / 60);
    const dayKey = s.started_at.slice(0, 10);
    if (dayBuckets.has(dayKey)) {
      dayBuckets.set(dayKey, (dayBuckets.get(dayKey) ?? 0) + mins);
    }
    const subKey = s.subject_id ?? 'general';
    subjectBuckets.set(subKey, (subjectBuckets.get(subKey) ?? 0) + mins);
  }

  const numericScores = attempts
    .map((a) => (typeof a.score === 'number' ? a.score : null))
    .filter((v): v is number => v !== null);
  const averageScore =
    numericScores.length > 0
      ? Number(
          (numericScores.reduce((acc, v) => acc + v, 0) / numericScores.length).toFixed(2)
        )
      : null;

  const passedCount = attempts.filter((a) => a.passed === true).length;
  const passedRate =
    attempts.length > 0 ? Math.round((passedCount / attempts.length) * 100) : null;

  return {
    totalStudyMinutes: streakRes.data?.total_study_minutes ?? 0,
    currentStreak: streakRes.data?.current_streak ?? 0,
    longestStreak: streakRes.data?.longest_streak ?? 0,
    sessionsCount: sessions.length,
    examsCompletedCount: attempts.length,
    averageScore,
    passedRate,
    minutesByDay: Array.from(dayBuckets.entries()).map(([date, minutes]) => ({
      date,
      minutes,
    })),
    minutesBySubject: Array.from(subjectBuckets.entries()).map(([subjectId, minutes]) => ({
      subjectId,
      minutes,
    })),
    scoresTrend: attempts.map((a) => ({
      date: (a.graded_at ?? '').slice(0, 10),
      score: Number(a.score ?? 0),
      title: examTitleMap.get(a.exam_id) ?? 'Bài thi',
    })),
  };
}
