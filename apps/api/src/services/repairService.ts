import {
  strings,
  type ApiStrings,
  type LangCode,
  type LessonEvent,
  type LessonPlan,
  type LessonStep,
  type RepairVisualRequest,
  type StyleId,
  DEFAULT_STYLE,
} from "@aipilot/protocol";
import { errorCodeFor, errorEvent } from "./errorMapping";
import { resolveStyle } from "./teacher/styles/registry";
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
  copy: ApiStrings,
  style: StyleId,
): LessonStep | undefined {
  if (origin === "talk") {
    const lastExchange = history[history.length - 1];
    if (!lastExchange) return undefined;
    return {
      index: stepIndex,
      title: copy.answerTitle,
      narration: lastExchange.answer,
      caption: copy.answerCaption,
      visualBrief: copy.answerBrief,
      visualKind: "svg",
      // Same reconstruction gap as the caption and brief above: the original answer picture's
      // style was never stored, so a redraw falls back to the lesson choice. Task 1.12
      // persists board items and removes the guess.
      style,
      labels: [],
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
  /** Hoisted for the catch, exactly as in `questionService` — see the note there. */
  let lang: LangCode = "en";
  try {
    const stored = deps.store.get(lessonId);
    const { plan, level, history } = stored;
    lang = stored.lang;
    const step = stepToRedraw(
      plan,
      history,
      stepIndex,
      request.origin,
      strings(lang).api,
      resolveStyle(stored.style, DEFAULT_STYLE),
    );
    if (!step) {
      yield* withLegacy(failed(strings(lang).api.repairFailed), deps.eventsLegacy);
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
      yield* withLegacy(failed(strings(lang).api.repairFailed), deps.eventsLegacy);
    }
    yield { type: "done" };
  } catch (error) {
    if (signal.aborted) return;
    deps.log.warn({ err: error }, "repair stream failed");
    yield errorEvent(errorCodeFor(error), lang);
  } finally {
    signal.removeEventListener("abort", stop);
    work.abort();
  }
}
