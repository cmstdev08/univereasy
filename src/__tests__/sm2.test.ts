import { describe, expect, it } from 'vitest';
import { calculateSm2Review } from '@/utils/sm2';

describe('sm2 — Spaced Repetition algorithm', () => {
  const fixedNow = new Date('2026-10-01T00:00:00.000Z');

  it('progresses intervals 1 -> 6 -> round(interval * easeFactor) for quality >= 3', () => {
    const first = calculateSm2Review({ easeFactor: 2.5, intervalDays: 0, repetitions: 0 }, 5, fixedNow);
    expect(first.repetitions).toBe(1);
    expect(first.intervalDays).toBe(1);
    expect(first.wasWrongLast).toBe(false);
    expect(first.easeFactor).toBe(2.6);
    expect(first.nextReviewAt).toBe('2026-10-02T00:00:00.000Z');

    const second = calculateSm2Review(
      { easeFactor: first.easeFactor, intervalDays: first.intervalDays, repetitions: first.repetitions },
      4,
      fixedNow
    );
    expect(second.repetitions).toBe(2);
    expect(second.intervalDays).toBe(6);
    expect(second.easeFactor).toBe(2.6);
    expect(second.nextReviewAt).toBe('2026-10-07T00:00:00.000Z');

    const third = calculateSm2Review(
      { easeFactor: second.easeFactor, intervalDays: second.intervalDays, repetitions: second.repetitions },
      4,
      fixedNow
    );
    expect(third.repetitions).toBe(3);
    expect(third.intervalDays).toBe(Math.round(6 * 2.6)); // 16
    expect(third.wasWrongLast).toBe(false);
  });

  it('resets repetitions to 0 and intervalDays to 1 when quality < 3 (wrong card)', () => {
    const res = calculateSm2Review({ easeFactor: 2.5, intervalDays: 18, repetitions: 4 }, 2, fixedNow);
    expect(res.repetitions).toBe(0);
    expect(res.intervalDays).toBe(1);
    expect(res.wasWrongLast).toBe(true);
    expect(res.easeFactor).toBeLessThan(2.5);
    expect(res.nextReviewAt).toBe('2026-10-02T00:00:00.000Z');
  });

  it('enforces the minimum easeFactor floor of 1.3', () => {
    const res = calculateSm2Review({ easeFactor: 1.35, intervalDays: 10, repetitions: 3 }, 0, fixedNow);
    expect(res.easeFactor).toBe(1.3);
    expect(res.repetitions).toBe(0);
    expect(res.intervalDays).toBe(1);
    expect(res.wasWrongLast).toBe(true);
  });
});
