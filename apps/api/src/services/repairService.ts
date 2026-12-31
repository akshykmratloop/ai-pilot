import type { LessonEvent, LessonPlan, LessonStep, RepairVisualRequest } from "@aipilot/protocol";
import { errorCodeFor, errorEvent } from "./errorMapping";
import { withLegacy } from "./legacyEvents";
import type { LessonDeps } from "./lessonService";
import type { ExchangeTurn } from "./teacher/prompts/tutor";
import { generateVisual } from "./teacher/visualGenerator";

/**
 * The step a repair redraws.
 *
 * Branches on `origin`, not on `stepIndex === ANSWER_VISUAL_INDEX` as it did before. The old
 * test could not tell an answer's picture from a plan step's once an answer stopped living at a
 * reserved index, so a talk-origin repair would have redrawn `plan.steps[stepIndex]` — a real
 * step, with the wrong content, replacing a picture the student was looking at.
 *
 * An answer has no stored step to redraw, so it is rebuilt from the last exchange. That
 * reconstruction is honest about what it loses: the original caption and brief were never
 * stored, so the redraw gets generic ones. Task 1.12 persists board items and removes the need.
 */
function stepToRedraw(
  plan: LessonPlan,
  history: readonly ExchangeTurn[],
  stepIndex: number,
  origin: RepairVisualRequest["origin"],
): LessonStep | undefined {
  if (origin === "talk") {
    const lastExchange = history[history.length - 1];
    if (!lastExchange) return undefined;
    return {
      index: stepIndex,
      title: "Answer",
      narration: lastExchange.answer,
      caption: "Answer visual",
      visualBrief: "An illustration of the answer",
      visualKind: "svg",
    };
  }
  return stepIndex < plan.steps.length ? plan.steps[stepIndex] : undefined;
}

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
  /**
   * The id is REUSED, never minted here. That is what makes a repair the same picture rather
   * than a new one, and it is what lets the client replace in place instead of appending.
   */
  const identity = { visualId: request.visualId, stepIndex, origin: request.origin };
  const failed = (reason: string): LessonEvent => ({
    type: "board_item_failed",
    ...identity,
    reason,
  });
  try {
    const { plan, level, lang, history } = deps.store.get(lessonId);
    const step = stepToRedraw(plan, history, stepIndex, request.origin);
    if (!step) {
      yield* withLegacy(failed("Could not redraw this picture"), deps.eventsLegacy);
      yield { type: "done" };
      return;
    }

    try {
      const item = await generateVisual(
        deps.llm,
        plan.topic,
        level,
        lang,
        step,
        identity,
        work.signal,
        request.errorMessage,
      );
      yield* withLegacy({ type: "board_item", item }, deps.eventsLegacy);
    } catch (error) {
      deps.log.warn({ err: error, stepIndex, visualId: identity.visualId }, "repair visual failed");
      yield* withLegacy(failed("Could not redraw this picture"), deps.eventsLegacy);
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
