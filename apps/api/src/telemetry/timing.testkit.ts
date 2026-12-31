import { startLessonTiming, type LessonTiming, type TimingLogger } from "./timing";

/** Shared by `timing.test.ts` and `timing.steps.test.ts`, which split only to stay under 200 lines. */

export interface CapturedLogger extends TimingLogger {
  lines: Array<{ context: LessonTiming; message: string }>;
}

export function logger(): CapturedLogger {
  const lines: Array<{ context: LessonTiming; message: string }> = [];
  return {
    lines,
    info: (context, message) => void lines.push({ context: context as LessonTiming, message }),
  };
}

/** Advances a fixed amount per reading, so every ms field is assertable. */
export function clock(stepMs: number): () => number {
  let now = 0;
  return () => {
    const value = now;
    now += stepMs;
    return value;
  };
}

export const recorder = (log: TimingLogger, now = clock(10), visualConcurrency = 8) =>
  startLessonTiming(log, {
    visualConcurrency,
    now,
    wallClock: () => new Date("2026-12-31T12:00:00.000Z"),
  });
