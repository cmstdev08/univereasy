-- ============================================================================
-- Migration 0004: Study Workspace, Timer, Planner, Gamification & Music
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL,
  mode TEXT NOT NULL CHECK (mode IN ('pomodoro', 'stopwatch', 'countdown', 'free')),
  goal_text TEXT,
  post_session_note TEXT,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  duration_seconds INT NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  laps JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.timer_states (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'pomodoro' CHECK (mode IN ('pomodoro', 'stopwatch', 'countdown')),
  status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'running', 'paused')),
  phase TEXT NOT NULL DEFAULT 'focus' CHECK (phase IN ('focus', 'break')),
  started_at TIMESTAMPTZ,
  paused_at TIMESTAMPTZ,
  accumulated_ms BIGINT NOT NULL DEFAULT 0 CHECK (accumulated_ms >= 0),
  target_ms BIGINT NOT NULL DEFAULT 1500000 CHECK (target_ms >= 0),
  pomodoro_focus_ms BIGINT NOT NULL DEFAULT 1500000 CHECK (pomodoro_focus_ms > 0),
  pomodoro_break_ms BIGINT NOT NULL DEFAULT 300000 CHECK (pomodoro_break_ms > 0),
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL,
  goal_text TEXT,
  laps JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.study_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  goal_type TEXT NOT NULL CHECK (goal_type IN ('daily', 'weekly', 'exam', 'custom')),
  target_value NUMERIC(10, 2) NOT NULL CHECK (target_value > 0),
  current_value NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (current_value >= 0),
  unit TEXT NOT NULL DEFAULT 'minutes',
  due_date DATE,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.planner_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  exam_id UUID REFERENCES public.exams(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('study', 'exam', 'deadline', 'review')),
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ,
  description TEXT,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.study_streaks (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  current_streak INT NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  longest_streak INT NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
  last_study_date DATE,
  total_study_minutes INT NOT NULL DEFAULT 0 CHECK (total_study_minutes >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.achievement_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL,
  criteria_type TEXT NOT NULL,
  criteria_value INT NOT NULL CHECK (criteria_value >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  badge_id UUID NOT NULL REFERENCES public.achievement_badges(id) ON DELETE CASCADE,
  earned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, badge_id)
);

CREATE TABLE IF NOT EXISTS public.music_tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  artist TEXT,
  genre TEXT NOT NULL DEFAULT 'Lofi',
  source_type TEXT NOT NULL CHECK (source_type IN ('storage', 'direct_url')),
  storage_path TEXT,
  direct_url TEXT,
  cover_path TEXT,
  media_kind TEXT NOT NULL DEFAULT 'audio' CHECK (media_kind IN ('audio', 'video_audio_only')),
  audio_only BOOLEAN NOT NULL DEFAULT true,
  mime_type TEXT,
  duration_seconds INT CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (source_type = 'storage' AND storage_path IS NOT NULL)
    OR (source_type = 'direct_url' AND direct_url IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.music_playlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.music_playlist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  playlist_id UUID NOT NULL REFERENCES public.music_playlists(id) ON DELETE CASCADE,
  track_id UUID NOT NULL REFERENCES public.music_tracks(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  UNIQUE (playlist_id, track_id)
);

CREATE TABLE IF NOT EXISTS public.ambient_sounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('storage', 'direct_url')),
  storage_path TEXT,
  direct_url TEXT,
  icon TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (source_type = 'storage' AND storage_path IS NOT NULL)
    OR (source_type = 'direct_url' AND direct_url IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.user_music_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  current_track_id UUID REFERENCES public.music_tracks(id) ON DELETE SET NULL,
  current_playlist_id UUID REFERENCES public.music_playlists(id) ON DELETE SET NULL,
  volume NUMERIC(3, 2) NOT NULL DEFAULT 0.60 CHECK (volume BETWEEN 0 AND 1),
  is_muted BOOLEAN NOT NULL DEFAULT false,
  shuffle_enabled BOOLEAN NOT NULL DEFAULT false,
  repeat_mode TEXT NOT NULL DEFAULT 'off' CHECK (repeat_mode IN ('off', 'one', 'all')),
  position_seconds NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (position_seconds >= 0),
  ambient_mix JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_study_sessions_user_started ON public.study_sessions(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_study_goals_user_due ON public.study_goals(user_id, is_completed, due_date);
CREATE INDEX IF NOT EXISTS idx_planner_events_user_start ON public.planner_events(user_id, start_at);
CREATE INDEX IF NOT EXISTS idx_user_badges_user ON public.user_badges(user_id, earned_at DESC);
CREATE INDEX IF NOT EXISTS idx_music_tracks_active_genre ON public.music_tracks(is_active, genre);
CREATE INDEX IF NOT EXISTS idx_music_playlists_user_public ON public.music_playlists(user_id, is_public);
CREATE INDEX IF NOT EXISTS idx_music_playlist_items_order ON public.music_playlist_items(playlist_id, position);
CREATE INDEX IF NOT EXISTS idx_ambient_sounds_active ON public.ambient_sounds(is_active, category);

-- Triggers for updated_at
DROP TRIGGER IF EXISTS trg_timer_states_updated_at ON public.timer_states;
CREATE TRIGGER trg_timer_states_updated_at
  BEFORE UPDATE ON public.timer_states
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_study_goals_updated_at ON public.study_goals;
CREATE TRIGGER trg_study_goals_updated_at
  BEFORE UPDATE ON public.study_goals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_planner_events_updated_at ON public.planner_events;
CREATE TRIGGER trg_planner_events_updated_at
  BEFORE UPDATE ON public.planner_events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_study_streaks_updated_at ON public.study_streaks;
CREATE TRIGGER trg_study_streaks_updated_at
  BEFORE UPDATE ON public.study_streaks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_music_tracks_updated_at ON public.music_tracks;
CREATE TRIGGER trg_music_tracks_updated_at
  BEFORE UPDATE ON public.music_tracks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_music_playlists_updated_at ON public.music_playlists;
CREATE TRIGGER trg_music_playlists_updated_at
  BEFORE UPDATE ON public.music_playlists
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_ambient_sounds_updated_at ON public.ambient_sounds;
CREATE TRIGGER trg_ambient_sounds_updated_at
  BEFORE UPDATE ON public.ambient_sounds
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_user_music_preferences_updated_at ON public.user_music_preferences;
CREATE TRIGGER trg_user_music_preferences_updated_at
  BEFORE UPDATE ON public.user_music_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timer_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievement_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_playlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_playlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ambient_sounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_music_preferences ENABLE ROW LEVEL SECURITY;

-- User-owned tables
DROP POLICY IF EXISTS "study_sessions_all_own" ON public.study_sessions;
CREATE POLICY "study_sessions_all_own"
  ON public.study_sessions FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "timer_states_all_own" ON public.timer_states;
CREATE POLICY "timer_states_all_own"
  ON public.timer_states FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "study_goals_all_own" ON public.study_goals;
CREATE POLICY "study_goals_all_own"
  ON public.study_goals FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "planner_events_all_own" ON public.planner_events;
CREATE POLICY "planner_events_all_own"
  ON public.planner_events FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "study_streaks_all_own" ON public.study_streaks;
CREATE POLICY "study_streaks_all_own"
  ON public.study_streaks FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_badges_all_own" ON public.user_badges;
CREATE POLICY "user_badges_all_own"
  ON public.user_badges FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_music_preferences_all_own" ON public.user_music_preferences;
CREATE POLICY "user_music_preferences_all_own"
  ON public.user_music_preferences FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- achievement_badges
DROP POLICY IF EXISTS "achievement_badges_select_authenticated" ON public.achievement_badges;
CREATE POLICY "achievement_badges_select_authenticated"
  ON public.achievement_badges FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "achievement_badges_write_admin" ON public.achievement_badges;
CREATE POLICY "achievement_badges_write_admin"
  ON public.achievement_badges FOR ALL
  TO authenticated
  USING (public.is_admin_mfa())
  WITH CHECK (public.is_admin_mfa());

-- music_tracks & ambient_sounds
DROP POLICY IF EXISTS "music_tracks_select_active_or_admin" ON public.music_tracks;
CREATE POLICY "music_tracks_select_active_or_admin"
  ON public.music_tracks FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_admin_mfa());

DROP POLICY IF EXISTS "music_tracks_insert_admin" ON public.music_tracks;
CREATE POLICY "music_tracks_insert_admin"
  ON public.music_tracks FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_mfa());

DROP POLICY IF EXISTS "music_tracks_update_admin" ON public.music_tracks;
CREATE POLICY "music_tracks_update_admin"
  ON public.music_tracks FOR UPDATE
  TO authenticated
  USING (public.is_admin_mfa())
  WITH CHECK (public.is_admin_mfa());

DROP POLICY IF EXISTS "music_tracks_delete_admin" ON public.music_tracks;
CREATE POLICY "music_tracks_delete_admin"
  ON public.music_tracks FOR DELETE
  TO authenticated
  USING (public.is_admin_mfa());

DROP POLICY IF EXISTS "ambient_sounds_select_active_or_admin" ON public.ambient_sounds;
CREATE POLICY "ambient_sounds_select_active_or_admin"
  ON public.ambient_sounds FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_admin_mfa());

DROP POLICY IF EXISTS "ambient_sounds_insert_admin" ON public.ambient_sounds;
CREATE POLICY "ambient_sounds_insert_admin"
  ON public.ambient_sounds FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_mfa());

DROP POLICY IF EXISTS "ambient_sounds_update_admin" ON public.ambient_sounds;
CREATE POLICY "ambient_sounds_update_admin"
  ON public.ambient_sounds FOR UPDATE
  TO authenticated
  USING (public.is_admin_mfa())
  WITH CHECK (public.is_admin_mfa());

DROP POLICY IF EXISTS "ambient_sounds_delete_admin" ON public.ambient_sounds;
CREATE POLICY "ambient_sounds_delete_admin"
  ON public.ambient_sounds FOR DELETE
  TO authenticated
  USING (public.is_admin_mfa());

-- music_playlists
DROP POLICY IF EXISTS "music_playlists_select_visible" ON public.music_playlists;
CREATE POLICY "music_playlists_select_visible"
  ON public.music_playlists FOR SELECT
  TO authenticated
  USING (
    (user_id IS NULL AND is_public = true)
    OR user_id = (SELECT auth.uid())
    OR public.is_admin_mfa()
  );

DROP POLICY IF EXISTS "music_playlists_insert_own_or_admin" ON public.music_playlists;
CREATE POLICY "music_playlists_insert_own_or_admin"
  ON public.music_playlists FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR public.is_admin_mfa()
  );

DROP POLICY IF EXISTS "music_playlists_update_own_or_admin" ON public.music_playlists;
CREATE POLICY "music_playlists_update_own_or_admin"
  ON public.music_playlists FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin_mfa())
  WITH CHECK (user_id = (SELECT auth.uid()) OR public.is_admin_mfa());

DROP POLICY IF EXISTS "music_playlists_delete_own_or_admin" ON public.music_playlists;
CREATE POLICY "music_playlists_delete_own_or_admin"
  ON public.music_playlists FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin_mfa());

-- music_playlist_items
DROP POLICY IF EXISTS "music_playlist_items_select_visible" ON public.music_playlist_items;
CREATE POLICY "music_playlist_items_select_visible"
  ON public.music_playlist_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.music_playlists mp
      WHERE mp.id = playlist_id
        AND (
          (mp.user_id IS NULL AND mp.is_public = true)
          OR mp.user_id = (SELECT auth.uid())
          OR public.is_admin_mfa()
        )
    )
  );

DROP POLICY IF EXISTS "music_playlist_items_insert_own_or_admin" ON public.music_playlist_items;
CREATE POLICY "music_playlist_items_insert_own_or_admin"
  ON public.music_playlist_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.music_playlists mp
      WHERE mp.id = playlist_id
        AND (mp.user_id = (SELECT auth.uid()) OR public.is_admin_mfa())
    )
  );

DROP POLICY IF EXISTS "music_playlist_items_update_own_or_admin" ON public.music_playlist_items;
CREATE POLICY "music_playlist_items_update_own_or_admin"
  ON public.music_playlist_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.music_playlists mp
      WHERE mp.id = playlist_id
        AND (mp.user_id = (SELECT auth.uid()) OR public.is_admin_mfa())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.music_playlists mp
      WHERE mp.id = playlist_id
        AND (mp.user_id = (SELECT auth.uid()) OR public.is_admin_mfa())
    )
  );

DROP POLICY IF EXISTS "music_playlist_items_delete_own_or_admin" ON public.music_playlist_items;
CREATE POLICY "music_playlist_items_delete_own_or_admin"
  ON public.music_playlist_items FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.music_playlists mp
      WHERE mp.id = playlist_id
        AND (mp.user_id = (SELECT auth.uid()) OR public.is_admin_mfa())
    )
  );
