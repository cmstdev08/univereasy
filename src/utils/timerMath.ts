import type { TimerLap, TimerMode, TimerPhase, TimerStatus } from '@/types/domain';

export interface TimerMathState {
  mode: TimerMode;
  status: TimerStatus;
  phase: TimerPhase;
  startedAt: number | null;
  pausedAt: number | null;
  accumulatedMs: number;
  targetMs: number;
  laps: TimerLap[];
}

export function createInitialTimerState(
  mode: TimerMode = 'pomodoro',
  targetMs = 25 * 60 * 1000,
  phase: TimerPhase = 'focus'
): TimerMathState {
  return {
    mode,
    status: 'idle',
    phase,
    startedAt: null,
    pausedAt: null,
    accumulatedMs: 0,
    targetMs: Math.max(0, targetMs),
    laps: [],
  };
}

export function computeElapsedMs(
  state: Pick<TimerMathState, 'status' | 'startedAt' | 'accumulatedMs'>,
  now: number = Date.now()
): number {
  if (state.status === 'running' && state.startedAt !== null) {
    return Math.max(0, state.accumulatedMs + Math.max(0, now - state.startedAt));
  }
  return Math.max(0, state.accumulatedMs);
}

export function computeRemainingMs(
  state: Pick<TimerMathState, 'status' | 'startedAt' | 'accumulatedMs' | 'targetMs'>,
  now: number = Date.now()
): number {
  return Math.max(0, state.targetMs - computeElapsedMs(state, now));
}

export function isTimerCompleted(
  state: Pick<TimerMathState, 'mode' | 'status' | 'startedAt' | 'accumulatedMs' | 'targetMs'>,
  now: number = Date.now()
): boolean {
  if (state.mode === 'stopwatch' || state.status !== 'running') {
    return false;
  }
  return computeElapsedMs(state, now) >= state.targetMs;
}

export function startTimer(state: TimerMathState, now: number = Date.now()): TimerMathState {
  if (state.status === 'running') {
    return state;
  }
  return {
    ...state,
    status: 'running',
    startedAt: now,
    pausedAt: null,
  };
}

export function pauseTimer(state: TimerMathState, now: number = Date.now()): TimerMathState {
  if (state.status !== 'running') {
    return state;
  }
  const elapsed = computeElapsedMs(state, now);
  return {
    ...state,
    status: 'paused',
    startedAt: null,
    pausedAt: now,
    accumulatedMs: elapsed,
  };
}

export function resumeTimer(state: TimerMathState, now: number = Date.now()): TimerMathState {
  if (state.status === 'running') {
    return state;
  }
  return {
    ...state,
    status: 'running',
    startedAt: now,
    pausedAt: null,
  };
}

export function resetTimer(
  state: TimerMathState,
  overrides?: Partial<Pick<TimerMathState, 'mode' | 'phase' | 'targetMs'>>
): TimerMathState {
  return {
    ...state,
    mode: overrides?.mode ?? state.mode,
    phase: overrides?.phase ?? state.phase,
    targetMs: overrides?.targetMs !== undefined ? Math.max(0, overrides.targetMs) : state.targetMs,
    status: 'idle',
    startedAt: null,
    pausedAt: null,
    accumulatedMs: 0,
    laps: [],
  };
}

export function recordLap(
  state: TimerMathState,
  label?: string,
  now: number = Date.now()
): TimerMathState {
  const elapsedMs = computeElapsedMs(state, now);
  const previousLapMs = state.laps.length > 0 ? state.laps[state.laps.length - 1].elapsedMs : 0;
  const splitMs = Math.max(0, elapsedMs - previousLapMs);
  const nextIndex = state.laps.length + 1;

  const newLap: TimerLap = {
    id: `lap-${nextIndex}-${now}`,
    label: label?.trim() || `Vòng ${nextIndex}`,
    elapsedMs,
    splitMs,
    recordedAt: new Date(now).toISOString(),
  };

  return {
    ...state,
    laps: [...state.laps, newLap],
  };
}
