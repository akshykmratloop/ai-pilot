import { LessonPlanSchema, type BoardItem, type LessonPlan } from "@aipilot/protocol";
import { PLAN_HEADER, PLAN_STEPS } from "./fixtures";

/**
 * Fixtures for the two suites that exercise the lesson store on disk (task 1.12).
 *
 * Shared because the writer's tests and the loader's tests describe two halves of one round trip
 * and have to agree on the bytes; a second copy of these ids is how they would stop agreeing.
 */

export const LESSON_ID = (n: number) =>
  `6f1c1a52-8d34-4c53-9d1c-0f6f0d2a9b${String(n).padStart(2, "0")}`;

export const VISUAL_ID = (n: number) =>
  `9a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c${String(n).padStart(2, "0")}`;

export const lessonPlan = (lessonId: string): LessonPlan =>
  LessonPlanSchema.parse({
    ...PLAN_HEADER,
    lessonId,
    topic: "Photosynthesis",
    steps: PLAN_STEPS.map((step, index) => ({ ...step, index })),
  });

export function boardItem(overrides: Partial<BoardItem> = {}): BoardItem {
  return {
    visualId: VISUAL_ID(1),
    stepIndex: 0,
    origin: "plan",
    lang: "en",
    style: "flat_vector",
    body: { format: "html", kind: "svg", html: "<svg viewBox='0 0 10 10'><circle r='3'/></svg>" },
    ...overrides,
  };
}

export interface CapturedLog {
  warn(context: Record<string, unknown>, message: string): void;
}

/** A logger whose lines a test can read, because "dropped loudly" is half of what `load` promises. */
export function captureWarnings(): {
  log: CapturedLog;
  warnings: { context: Record<string, unknown>; message: string }[];
} {
  const warnings: { context: Record<string, unknown>; message: string }[] = [];
  return {
    warnings,
    log: { warn: (context, message) => void warnings.push({ context, message }) },
  };
}
