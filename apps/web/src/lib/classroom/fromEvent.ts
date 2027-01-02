import type { LessonEvent } from "../sse/stream";
import { LESSON_SCOPE, mark } from "../perf/marks";
import type { ClassroomAction } from "./reducer.actions";
import { actions } from "./reducer.actions";
import { carriesPlan, type StreamKind } from "./types";

/**
 * Turning one lesson event into one classroom action.
 *
 * Its own module since task 1.12, because a RESUMED class goes through exactly this function too:
 * the server replays a stored class as the same events a fresh subscriber would have seen, so the
 * classroom is rebuilt by the live path rather than by a second rehydrate path beside it. A second
 * path is how a resumed class drifts from a fresh one in ways nobody notices until a student is
 * looking at it.
 */

/** Defined in `types` so `reducer.actions` can name it without importing this module back. */
export type { StreamKind } from "./types";

/** Makes the switch below exhaustive at COMPILE time: a `default: return null` is what let
 *  `board_item` — and any future variant — be dropped without a word. */
function assertNever(event: never): never {
  throw new Error(`Unhandled lesson event: ${JSON.stringify(event)}`);
}

export function toAction(event: LessonEvent, kind: StreamKind): ClassroomAction | null {
  // A replacement plan is still a plan; an answer's stream carries neither.
  const hasPlan = carriesPlan(kind);
  switch (event.type) {
    case "plan_started":
      return kind === "lesson"
        ? actions.planStarted(event.lessonId, event.topic, event.level, event.lang)
        : null;
    case "plan_step":
      return hasPlan ? actions.planStep(event.step) : null;
    case "plan":
      if (!hasPlan) return null;
      // Since the planner streams, this means "the plan is COMPLETE" — not "the first
      // content arrived", which it used to mean and which is now `first-step-received`.
      mark("plan-received", LESSON_SCOPE);
      return actions.plan(event.plan);
    case "board_item":
      return actions.boardItem(event.item);
    case "board_item_failed":
      return actions.boardItemFailed(event.visualId, event.stepIndex, event.origin, event.reason);
    case "answer":
      return actions.answer(event.narration, event.caption, event.insertAfterStep, event.hasVisual);
    case "done":
      return actions.done();
    case "error":
      return actions.error(event.code, event.message, kind);
    // Ignored on purpose, and listed rather than left to a default: the server still emits the
    // unnamed pair beside the named one, and a picture it cannot name cannot be repaired.
    case "step_visual":
    case "step_visual_failed":
      return null;
    default:
      return assertNever(event);
  }
}
