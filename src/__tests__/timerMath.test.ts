import { describe, expect, it } from 'vitest';
import {
  computeElapsedMs,
  computeRemainingMs,
  createInitialTimerState,
  isTimerCompleted,
  pauseTimer,
  recordLap,
  resetTimer,
  resumeTimer,
  startTimer,
} from '@/utils/timerMath';

describe('timerMath — timestamp-based drift-free timer math', () => {
  it('initializes idle state with non-negative targetMs', () => {
    const state = createInitialTimerState('pomodoro', 25 * 60 * 1000, 'focus');
    expect(state.status).toBe('idle');
    expect(state.mode).toBe('pomodoro');
    expect(state.phase).toBe('focus');
    expect(state.startedAt).toBeNull();
    expect(state.accumulatedMs).toBe(0);
    expect(computeElapsedMs(state, 1_000_000)).toBe(0);
    expect(computeRemainingMs(state, 1_000_000)).toBe(25 * 60 * 1000);
    expect(isTimerCompleted(state, 1_000_000)).toBe(false);
  });

  it('maintains zero drift across simulated tab sleep and page reload for Pomodoro', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialTimerState('pomodoro', 25 * 60 * 1000, 'focus');
    const running = startTimer(initial, t0);

    // Simulate tab sleeping for 12 minutes without any setInterval ticks
    const afterSleep = t0 + 12 * 60 * 1000;
    expect(computeElapsedMs(running, afterSleep)).toBe(12 * 60 * 1000);
    expect(computeRemainingMs(running, afterSleep)).toBe(13 * 60 * 1000);
    expect(isTimerCompleted(running, afterSleep)).toBe(false);

    // Pause at 12 minutes, sleep while paused for 1 hour (must NOT accumulate while paused)
    const paused = pauseTimer(running, afterSleep);
    expect(paused.status).toBe('paused');
    expect(paused.accumulatedMs).toBe(12 * 60 * 1000);
    expect(paused.startedAt).toBeNull();

    const afterPausedHour = afterSleep + 60 * 60 * 1000;
    expect(computeElapsedMs(paused, afterPausedHour)).toBe(12 * 60 * 1000);

    // Simulate reload by serializing & deserializing state, then resuming
    const reloaded = JSON.parse(JSON.stringify(paused)) as typeof paused;
    const resumed = resumeTimer(reloaded, afterPausedHour);
    expect(resumed.status).toBe('running');

    // Advance another 13 minutes -> exact 25 minutes completion
    const completedAt = afterPausedHour + 13 * 60 * 1000;
    expect(computeElapsedMs(resumed, completedAt)).toBe(25 * 60 * 1000);
    expect(computeRemainingMs(resumed, completedAt)).toBe(0);
    expect(isTimerCompleted(resumed, completedAt)).toBe(true);
  });

  it('handles Countdown completion and never marks Stopwatch as completed', () => {
    const t0 = 2_000_000_000_000;
    const countdown = startTimer(createInitialTimerState('countdown', 10 * 60 * 1000), t0);
    expect(isTimerCompleted(countdown, t0 + 9 * 60 * 1000)).toBe(false);
    expect(isTimerCompleted(countdown, t0 + 10 * 60 * 1000)).toBe(true);
    expect(computeRemainingMs(countdown, t0 + 15 * 60 * 1000)).toBe(0);

    const stopwatch = startTimer(createInitialTimerState('stopwatch', 0), t0);
    expect(isTimerCompleted(stopwatch, t0 + 3600_000)).toBe(false);
    expect(computeElapsedMs(stopwatch, t0 + 3600_000)).toBe(3600_000);
  });

  it('records Stopwatch laps with accurate elapsedMs and splitMs and supports reset', () => {
    const t0 = 3_000_000_000_000;
    let sw = startTimer(createInitialTimerState('stopwatch', 0), t0);

    sw = recordLap(sw, 'Đọc chương 1', t0 + 45_000);
    expect(sw.laps).toHaveLength(1);
    expect(sw.laps[0].label).toBe('Đọc chương 1');
    expect(sw.laps[0].elapsedMs).toBe(45_000);
    expect(sw.laps[0].splitMs).toBe(45_000);

    sw = recordLap(sw, undefined, t0 + 105_000);
    expect(sw.laps).toHaveLength(2);
    expect(sw.laps[1].label).toBe('Vòng 2');
    expect(sw.laps[1].elapsedMs).toBe(105_000);
    expect(sw.laps[1].splitMs).toBe(60_000);

    const reset = resetTimer(sw, { targetMs: 50 * 60 * 1000, mode: 'pomodoro', phase: 'break' });
    expect(reset.status).toBe('idle');
    expect(reset.accumulatedMs).toBe(0);
    expect(reset.laps).toEqual([]);
    expect(reset.mode).toBe('pomodoro');
    expect(reset.phase).toBe('break');
    expect(reset.targetMs).toBe(50 * 60 * 1000);
  });

  it('guards against clock skew (now < startedAt) and duplicate start/pause calls', () => {
    const t0 = 5_000_000_000_000;
    const running = startTimer(createInitialTimerState('pomodoro', 1500_000), t0);
    expect(startTimer(running, t0 + 5000)).toBe(running);
    expect(computeElapsedMs(running, t0 - 10_000)).toBe(0);

    const idle = createInitialTimerState('pomodoro', 1500_000);
    expect(pauseTimer(idle, t0)).toBe(idle);
  });
});
