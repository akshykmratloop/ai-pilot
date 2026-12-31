import type { CreateLessonRequest, LessonEvent, LessonStep } from "@aipilot/protocol";
import type { LessonDeps } from "./lessonService";
import { generateVisual } from "./teacher/visualGenerator";
import { createLimiter, inCompletionOrder } from "./visualEvents";

/** Drawing the pictures, kept out of `lessonService` so the generator there stays a shell. */

export type VisualJob = () => Promise<LessonEvent>;

/**
 * One picture. Resolves to the failure event rather than rejecting, so one dead step is a
 * fallback card and never a dead lesson.
 */
export function drawStep(
  deps: LessonDeps,
  topic: string,
  request: CreateLessonRequest,
  step: LessonStep,
  signal: AbortSignal,
): VisualJob {
  return async () => {
    try {
      const visual = await generateVisual(
        deps.llm,
        topic,
        request.level,
        step,
        step.index,
        signal,
        undefined,
        deps.onRepair,
      );
      return { type: "step_visual", visual };
    } catch (error) {
      deps.log.warn({ err: error, stepIndex: step.index }, "step visual failed");
      return {
        type: "step_visual_failed",
        stepIndex: step.index,
        reason: "Could not draw this step",
      };
    }
  };
}

/**
 * Starts every step's picture at once (up to the concurrency cap) and yields them as they
 * finish. `jobs` is a closed set: the interleaved form, where steps keep arriving while
 * earlier pictures are still drawing, lands with the streaming planner.
 */
export function streamVisuals(
  deps: LessonDeps,
  topic: string,
  request: CreateLessonRequest,
  steps: readonly LessonStep[],
  signal: AbortSignal,
): AsyncGenerator<LessonEvent> {
  const limit = createLimiter(deps.visualConcurrency);
  return inCompletionOrder(
    steps.map((step) => limit(drawStep(deps, topic, request, step, signal))),
  );
}
