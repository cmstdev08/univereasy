export interface Sm2Input {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
}

export interface Sm2Result {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  wasWrongLast: boolean;
  nextReviewAt: string;
}

export function calculateSm2Review(
  input: Sm2Input,
  quality: number,
  now: Date = new Date()
): Sm2Result {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  const currentEf = Math.max(1.3, Number.isFinite(input.easeFactor) ? input.easeFactor : 2.5);
  const currentReps = Math.max(0, Math.floor(input.repetitions));
  const currentInterval = Math.max(0, Math.floor(input.intervalDays));

  let repetitions: number;
  let intervalDays: number;
  let wasWrongLast: boolean;

  if (q < 3) {
    repetitions = 0;
    intervalDays = 1;
    wasWrongLast = true;
  } else {
    repetitions = currentReps + 1;
    if (repetitions === 1) {
      intervalDays = 1;
    } else if (repetitions === 2) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(1, Math.round(currentInterval * currentEf));
    }
    wasWrongLast = false;
  }

  const efDelta = 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02);
  const easeFactor = Math.max(1.3, Number((currentEf + efDelta).toFixed(2)));
  const nextReviewDate = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);

  return {
    easeFactor,
    intervalDays,
    repetitions,
    wasWrongLast,
    nextReviewAt: nextReviewDate.toISOString(),
  };
}
