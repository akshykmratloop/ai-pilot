import {
  ANSWER_VISUAL_INDEX,
  type LessonEvent,
  type LessonStep,
  type RepairVisualRequest,
} from "@aipilot/protocol";
import { errorCodeFor, errorEvent } from "./errorMapping";
import type { LessonDeps } from "./lessonService";
import { generateVisual } from "./teacher/visualGenerator";

/** Streams a regenerated visual for a step, with a runtime error hint. */
export async function* repairVisualEvents(
  deps: LessonDeps,
  lessonId: string,
  stepIndex: number,
  request: RepairVisualRequest,
  signal: AbortSignal,
): AsyncGenerator<LessonEvent> {
  const work = new AbortController();
  const stop = () => work.abort();
  signal.addEventListener("abort", stop, { once: true });
  try {
    const { plan, level, history } = deps.store.get(lessonId);

    let step: LessonStep | undefined;
    if (stepIndex === ANSWER_VISUAL_INDEX) {
      // Reconstruct from the most recent answer in history
      const lastExchange = history[history.length - 1];
      if (!lastExchange) {
        yield {
          type: "step_visual_failed",
          stepIndex: ANSWER_VISUAL_INDEX,
          reason: "Could not redraw this picture",
        };
        yield { type: "done" };
        return;
      }
      step = {
        index: ANSWER_VISUAL_INDEX,
        title: "Answer",
        narration: lastExchange.answer,
        caption: "Answer visual", // Fallback caption
        visualBrief: "An illustration of the answer",
        visualKind: "svg" as const,
      };
    } else if (stepIndex < plan.steps.length) {
      step = plan.steps[stepIndex];
    }

    if (!step) {
      yield {
        type: "step_visual_failed",
        stepIndex,
        reason: "Could not redraw this picture",
      };
      yield { type: "done" };
      return;
    }

    try {
      const visual = await generateVisual(
        deps.llm,
        plan.topic,
        level,
        step,
        stepIndex,
        work.signal,
        request.errorMessage,
      );
      yield { type: "step_visual", visual };
    } catch (error) {
      deps.log.warn({ err: error, stepIndex }, "repair visual failed");
      yield {
        type: "step_visual_failed",
        stepIndex,
        reason: "Could not redraw this picture",
      };
    }
    yield { type: "done" };
  } catch (error) {
    if (signal.aborted) return;
    deps.log.warn({ err: error }, "repair stream failed");
    yield errorEvent(errorCodeFor(error));
  } finally {
    signal.removeEventListener("abort", stop);
    work.abort();
  }
}
