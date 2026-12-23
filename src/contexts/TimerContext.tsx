import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, supabase } from '@/services/supabase';
import type { Json } from '@/types/database';
import type { TimerLap, TimerMode, TimerPhase, TimerStateRow } from '@/types/domain';
import {
  computeElapsedMs,
  computeRemainingMs,
  createInitialTimerState,
  isTimerCompleted,
  pauseTimer as mathPauseTimer,
  recordLap as mathRecordLap,
  resetTimer as mathResetTimer,
  resumeTimer as mathResumeTimer,
  startTimer as mathStartTimer,
  type TimerMathState,
} from '@/utils/timerMath';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface TimerContextValue {
  timerState: TimerMathState;
  elapsedMs: number;
  remainingMs: number;
  pomodoroFocusMs: number;
  pomodoroBreakMs: number;
  subjectId: string | null;
  chapterId: string | null;
  goalText: string;
  isSyncing: boolean;
  start: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  reset: () => Promise<void>;
  addLap: (label?: string) => Promise<void>;
  configureMode: (params: {
    mode: TimerMode;
    targetMs?: number;
    pomodoroFocusMs?: number;
    pomodoroBreakMs?: number;
    phase?: TimerPhase;
  }) => Promise<void>;
  setStudyContext: (params: {
    subjectId?: string | null;
    chapterId?: string | null;
    goalText?: string;
  }) => Promise<void>;
  completeAndSaveSession: (postSessionNote?: string) => Promise<boolean>;
}

const TimerContext = createContext<TimerContextValue | undefined>(undefined);

const DEFAULT_FOCUS_MS = 25 * 60 * 1000;
const DEFAULT_BREAK_MS = 5 * 60 * 1000;

function parseLaps(raw: Json | undefined): TimerLap[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, Json> => Boolean(item && typeof item === 'object' && !Array.isArray(item)))
    .map((item, idx) => ({
      id: typeof item.id === 'string' ? item.id : `lap-${idx + 1}`,
      label: typeof item.label === 'string' ? item.label : `Vòng ${idx + 1}`,
      elapsedMs: typeof item.elapsedMs === 'number' ? item.elapsedMs : 0,
      splitMs: typeof item.splitMs === 'number' ? item.splitMs : 0,
      recordedAt: typeof item.recordedAt === 'string' ? item.recordedAt : new Date().toISOString(),
    }));
}

export function TimerProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [timerState, setTimerState] = useState<TimerMathState>(() =>
    createInitialTimerState('pomodoro', DEFAULT_FOCUS_MS, 'focus')
  );
  const [pomodoroFocusMs, setPomodoroFocusMs] = useState<number>(DEFAULT_FOCUS_MS);
  const [pomodoroBreakMs, setPomodoroBreakMs] = useState<number>(DEFAULT_BREAK_MS);
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [goalText, setGoalText] = useState<string>('');
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const stateRef = useRef<TimerMathState>(timerState);
  stateRef.current = timerState;

  const metaRef = useRef({
    pomodoroFocusMs,
    pomodoroBreakMs,
    subjectId,
    chapterId,
    goalText,
  });
  metaRef.current = {
    pomodoroFocusMs,
    pomodoroBreakMs,
    subjectId,
    chapterId,
    goalText,
  };

  const completingRef = useRef<boolean>(false);
  const lastCompletedSignatureRef = useRef<string | null>(null);

  const persistTimerState = useCallback(
    async (
      nextState: TimerMathState,
      metaOverrides?: Partial<{
        pomodoroFocusMs: number;
        pomodoroBreakMs: number;
        subjectId: string | null;
        chapterId: string | null;
        goalText: string;
      }>
    ) => {
      if (!isSupabaseConfigured || !user) return;
      const meta = { ...metaRef.current, ...metaOverrides };
      setIsSyncing(true);
      try {
        await supabase.from('timer_states').upsert(
          {
            user_id: user.id,
            mode: nextState.mode,
            status: nextState.status,
            phase: nextState.phase,
            started_at: nextState.startedAt ? new Date(nextState.startedAt).toISOString() : null,
            paused_at: nextState.pausedAt ? new Date(nextState.pausedAt).toISOString() : null,
            accumulated_ms: nextState.accumulatedMs,
            target_ms: nextState.targetMs,
            pomodoro_focus_ms: meta.pomodoroFocusMs,
            pomodoro_break_ms: meta.pomodoroBreakMs,
            subject_id: meta.subjectId,
            chapter_id: meta.chapterId,
            goal_text: meta.goalText || null,
            laps: nextState.laps as unknown as Json,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [user]
  );

  const handleAutoCompletion = useCallback(
    async (
      snapshot: TimerMathState,
      metaOverride?: {
        pomodoroFocusMs: number;
        pomodoroBreakMs: number;
        subjectId: string | null;
        chapterId: string | null;
        goalText: string;
      }
    ) => {
      const signature = `${snapshot.mode}:${snapshot.phase}:${snapshot.startedAt ?? 'none'}:${snapshot.targetMs}`;
      if (completingRef.current || lastCompletedSignatureRef.current === signature) {
        return;
      }

      completingRef.current = true;
      lastCompletedSignatureRef.current = signature;

      try {
        const cappedDurationSeconds = Math.max(1, Math.round(snapshot.targetMs / 1000));
        const endIso = new Date().toISOString();
        const startTimeMs = snapshot.startedAt
          ? snapshot.startedAt - snapshot.accumulatedMs
          : Date.now() - snapshot.targetMs;
        const startIso = new Date(startTimeMs).toISOString();
        const meta = metaOverride ?? metaRef.current;

        if (isSupabaseConfigured && user) {
          const { error: insertErr } = await supabase.from('study_sessions').insert({
            user_id: user.id,
            subject_id: meta.subjectId,
            chapter_id: meta.chapterId,
            mode: snapshot.mode,
            goal_text: meta.goalText || null,
            started_at: startIso,
            ended_at: endIso,
            duration_seconds: cappedDurationSeconds,
            laps: snapshot.laps as unknown as Json,
          });

          if (!insertErr) {
            const minutes = Math.max(1, Math.round(cappedDurationSeconds / 60));
            await supabase.rpc('update_study_streak', {
              p_user_id: user.id,
              p_minutes: minutes,
            });
          }
        }

        let nextState: TimerMathState;
        if (snapshot.mode === 'pomodoro' && snapshot.phase === 'focus') {
          nextState = mathResetTimer(snapshot, {
            mode: 'pomodoro',
            phase: 'break',
            targetMs: meta.pomodoroBreakMs,
          });
          showToast({
            title: 'Hoàn thành phiên tập trung Pomodoro!',
            description: 'Phiên học đã được ghi nhận. Bạn có thể bắt đầu giờ nghỉ ngắn.',
            variant: 'success',
          });
        } else if (snapshot.mode === 'pomodoro' && snapshot.phase === 'break') {
          nextState = mathResetTimer(snapshot, {
            mode: 'pomodoro',
            phase: 'focus',
            targetMs: meta.pomodoroFocusMs,
          });
          showToast({
            title: 'Hết giờ nghỉ!',
            description: 'Sẵn sàng cho phiên tập trung tiếp theo.',
            variant: 'info',
          });
        } else {
          nextState = mathResetTimer(snapshot);
          showToast({
            title: 'Hoàn thành đồng hồ đếm ngược!',
            description: 'Phiên học của bạn đã được lưu vào nhật ký học tập.',
            variant: 'success',
          });
        }

        setTimerState(nextState);
        setNowTick(Date.now());
        await persistTimerState(nextState, meta);
      } finally {
        completingRef.current = false;
      }
    },
    [persistTimerState, showToast, user]
  );

  // Hydrate timer state from Supabase on auth
  useEffect(() => {
    if (!isSupabaseConfigured || !user) return;
    let active = true;

    const loadTimer = async () => {
      const { data } = await supabase
        .from('timer_states')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!active || !data) return;
      const row = data as TimerStateRow;

      const loaded: TimerMathState = {
        mode: row.mode,
        status: row.status,
        phase: row.phase ?? 'focus',
        startedAt: row.started_at ? new Date(row.started_at).getTime() : null,
        pausedAt: row.paused_at ? new Date(row.paused_at).getTime() : null,
        accumulatedMs: Number(row.accumulated_ms ?? 0),
        targetMs: Number(row.target_ms ?? DEFAULT_FOCUS_MS),
        laps: parseLaps(row.laps),
      };

      const nextFocusMs = Number(row.pomodoro_focus_ms ?? DEFAULT_FOCUS_MS);
      const nextBreakMs = Number(row.pomodoro_break_ms ?? DEFAULT_BREAK_MS);
      const nextSubjectId = row.subject_id ?? null;
      const nextChapterId = row.chapter_id ?? null;
      const nextGoalText = row.goal_text ?? '';

      const syncedMeta = {
        pomodoroFocusMs: nextFocusMs,
        pomodoroBreakMs: nextBreakMs,
        subjectId: nextSubjectId,
        chapterId: nextChapterId,
        goalText: nextGoalText,
      };
      metaRef.current = syncedMeta;

      setPomodoroFocusMs(nextFocusMs);
      setPomodoroBreakMs(nextBreakMs);
      setSubjectId(nextSubjectId);
      setChapterId(nextChapterId);
      setGoalText(nextGoalText);
      setTimerState(loaded);
      setNowTick(Date.now());

      if (isTimerCompleted(loaded, Date.now())) {
        await handleAutoCompletion(loaded, syncedMeta);
      }
    };

    void loadTimer();
    return () => {
      active = false;
    };
  }, [handleAutoCompletion, user]);

  // 250ms tick & visibilitychange wakeup
  useEffect(() => {
    const syncTick = () => {
      const now = Date.now();
      setNowTick(now);
      const current = stateRef.current;
      if (isTimerCompleted(current, now)) {
        void handleAutoCompletion(current);
      }
    };

    const interval =
      timerState.status === 'running' ? setInterval(syncTick, 250) : null;

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        syncTick();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    return () => {
      if (interval) clearInterval(interval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [handleAutoCompletion, timerState.status]);

  const start = useCallback(async () => {
    lastCompletedSignatureRef.current = null;
    const next = mathStartTimer(stateRef.current, Date.now());
    setTimerState(next);
    setNowTick(Date.now());
    await persistTimerState(next);
  }, [persistTimerState]);

  const pause = useCallback(async () => {
    const next = mathPauseTimer(stateRef.current, Date.now());
    setTimerState(next);
    setNowTick(Date.now());
    await persistTimerState(next);
  }, [persistTimerState]);

  const resume = useCallback(async () => {
    const next = mathResumeTimer(stateRef.current, Date.now());
    setTimerState(next);
    setNowTick(Date.now());
    await persistTimerState(next);
  }, [persistTimerState]);

  const reset = useCallback(async () => {
    lastCompletedSignatureRef.current = null;
    const next = mathResetTimer(stateRef.current);
    setTimerState(next);
    setNowTick(Date.now());
    await persistTimerState(next);
  }, [persistTimerState]);

  const addLap = useCallback(
    async (label?: string) => {
      const next = mathRecordLap(stateRef.current, label, Date.now());
      setTimerState(next);
      await persistTimerState(next);
    },
    [persistTimerState]
  );

  const configureMode = useCallback(
    async ({
      mode,
      targetMs,
      pomodoroFocusMs: nextFocusMs,
      pomodoroBreakMs: nextBreakMs,
      phase,
    }: {
      mode: TimerMode;
      targetMs?: number;
      pomodoroFocusMs?: number;
      pomodoroBreakMs?: number;
      phase?: TimerPhase;
    }) => {
      const effectiveFocus = nextFocusMs ?? metaRef.current.pomodoroFocusMs;
      const effectiveBreak = nextBreakMs ?? metaRef.current.pomodoroBreakMs;
      setPomodoroFocusMs(effectiveFocus);
      setPomodoroBreakMs(effectiveBreak);

      const resolvedPhase: TimerPhase = phase ?? 'focus';
      const resolvedTarget =
        targetMs ??
        (mode === 'pomodoro'
          ? resolvedPhase === 'break'
            ? effectiveBreak
            : effectiveFocus
          : mode === 'countdown'
            ? 30 * 60 * 1000
            : 0);

      lastCompletedSignatureRef.current = null;
      const next = mathResetTimer(stateRef.current, {
        mode,
        phase: resolvedPhase,
        targetMs: resolvedTarget,
      });
      setTimerState(next);
      setNowTick(Date.now());
      await persistTimerState(next, {
        pomodoroFocusMs: effectiveFocus,
        pomodoroBreakMs: effectiveBreak,
      });
    },
    [persistTimerState]
  );

  const setStudyContext = useCallback(
    async (params: {
      subjectId?: string | null;
      chapterId?: string | null;
      goalText?: string;
    }) => {
      const nextSubject = params.subjectId !== undefined ? params.subjectId : metaRef.current.subjectId;
      const nextChapter = params.chapterId !== undefined ? params.chapterId : metaRef.current.chapterId;
      const nextGoal = params.goalText !== undefined ? params.goalText : metaRef.current.goalText;

      setSubjectId(nextSubject);
      setChapterId(nextChapter);
      setGoalText(nextGoal);

      await persistTimerState(stateRef.current, {
        subjectId: nextSubject,
        chapterId: nextChapter,
        goalText: nextGoal,
      });
    },
    [persistTimerState]
  );

  const completeAndSaveSession = useCallback(
    async (postSessionNote?: string): Promise<boolean> => {
      const now = Date.now();
      const snapshot = stateRef.current;
      const rawElapsedMs = computeElapsedMs(snapshot, now);
      const effectiveMs =
        snapshot.mode === 'stopwatch'
          ? rawElapsedMs
          : Math.min(rawElapsedMs, snapshot.targetMs);
      const durationSeconds = Math.round(effectiveMs / 1000);

      if (durationSeconds <= 0) {
        showToast({
          title: 'Chưa có thời gian học để lưu',
          description: 'Hãy chạy đồng hồ ít nhất vài giây trước khi lưu phiên học.',
          variant: 'warning',
        });
        return false;
      }

      if (isSupabaseConfigured && user) {
        const meta = metaRef.current;
        const startIso = new Date(now - effectiveMs).toISOString();
        const endIso = new Date(now).toISOString();
        const { error } = await supabase.from('study_sessions').insert({
          user_id: user.id,
          subject_id: meta.subjectId,
          chapter_id: meta.chapterId,
          mode: snapshot.mode,
          goal_text: meta.goalText || null,
          post_session_note: postSessionNote?.trim() || null,
          started_at: startIso,
          ended_at: endIso,
          duration_seconds: durationSeconds,
          laps: snapshot.laps as unknown as Json,
        });

        if (error) {
          showToast({
            title: 'Lỗi lưu phiên học',
            description: error.message,
            variant: 'error',
          });
          return false;
        }

        const minutes = Math.max(1, Math.round(durationSeconds / 60));
        await supabase.rpc('update_study_streak', {
          p_user_id: user.id,
          p_minutes: minutes,
        });
      }

      const resetState = mathResetTimer(snapshot);
      setTimerState(resetState);
      setNowTick(Date.now());
      await persistTimerState(resetState);

      showToast({
        title: 'Đã lưu phiên học',
        description: 'Thời gian học và chuỗi ngày học tập đã được cập nhật.',
        variant: 'success',
      });
      return true;
    },
    [persistTimerState, showToast, user]
  );

  const elapsedMs = computeElapsedMs(timerState, nowTick);
  const remainingMs = computeRemainingMs(timerState, nowTick);

  const value = useMemo<TimerContextValue>(
    () => ({
      timerState,
      elapsedMs,
      remainingMs,
      pomodoroFocusMs,
      pomodoroBreakMs,
      subjectId,
      chapterId,
      goalText,
      isSyncing,
      start,
      pause,
      resume,
      reset,
      addLap,
      configureMode,
      setStudyContext,
      completeAndSaveSession,
    }),
    [
      timerState,
      elapsedMs,
      remainingMs,
      pomodoroFocusMs,
      pomodoroBreakMs,
      subjectId,
      chapterId,
      goalText,
      isSyncing,
      start,
      pause,
      resume,
      reset,
      addLap,
      configureMode,
      setStudyContext,
      completeAndSaveSession,
    ]
  );

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
}

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) {
    throw new Error('useTimer phải được sử dụng bên trong TimerProvider.');
  }
  return ctx;
}
